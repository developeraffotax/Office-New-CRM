import { useEffect, useRef, useState } from "react";
import {
  MdClose,
  MdFormatBold,
  MdFormatClear,
  MdFormatColorText,
  MdFormatItalic,
  MdFormatUnderlined,
  MdImage,
  MdInsertLink,
  MdRedo,
  MdUndo,
} from "react-icons/md";

/**
 * Visual editor for an email signature.
 *
 * The signature's own HTML is put into an iframe and edited in place, so its tables, inline
 * styles and images are never rebuilt (a rich-text library would flatten them). The iframe
 * also keeps the CRM's stylesheet off the signature, so it looks the way it will in an email.
 *
 * Props: value (HTML string), onChange(html) - called only after a real edit, height
 */

// The Content-Security-Policy stops any script inside a signature from running in the editor.
const SHELL = `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src * data: blob:; style-src 'unsafe-inline' https:; font-src https: data:">
<style>
  html, body { margin: 0; }
  body {
    padding: 16px; min-height: calc(100vh - 32px); outline: none; cursor: text;
    font: 13px/1.5 Arial, Helvetica, sans-serif; color: #111827; word-break: break-word;
  }
  img { cursor: pointer; }
</style></head><body></body></html>`;

const FONT_SIZES = [10, 11, 12, 13, 14, 16, 18, 20, 24, 28];
const COLORS = [
  "#111827", "#4b5563", "#9ca3af", "#ffffff",
  "#ea580c", "#f59e0b", "#dc2626", "#16a34a",
  "#0d9488", "#2563eb", "#7c3aed", "#db2777",
];
const HISTORY_LIMIT = 100;

/* ------------------------------ small helpers ------------------------------ */

// Link typed by a person -> a safe href ("" when it cannot be used)
export function cleanUrl(raw = "") {
  const v = String(raw).trim();
  if (!v) return "";
  if (/^(javascript|data|vbscript|file):/i.test(v)) return "";
  if (/^(https?:\/\/|mailto:|tel:|#)/i.test(v)) return v;
  if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(v)) return `mailto:${v}`;
  if (/^\+?[\d\s()-]{6,}$/.test(v)) return `tel:${v.replace(/[^\d+]/g, "")}`;
  return `https://${v.replace(/^\/+/, "")}`;
}

export function cleanImageUrl(raw = "") {
  const v = String(raw).trim();
  if (!v) return "";
  if (/^(https?:\/\/|data:image\/)/i.test(v)) return v;
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return "";
  return `https://${v.replace(/^\/+/, "")}`;
}

const elementOf = (node) => (node?.nodeType === 1 ? node : node?.parentElement || null);

// The image a selection holds, when it holds exactly one image and nothing else
function imageInRange(range) {
  if (range.collapsed) return null;
  const { startContainer, startOffset, endContainer, endOffset } = range;
  if (startContainer !== endContainer || startContainer.nodeType !== 1) return null;
  if (endOffset - startOffset !== 1) return null;
  const node = startContainer.childNodes[startOffset];
  return node?.nodeName === "IMG" ? node : null;
}

// An image's size is written both as an attribute and as a style: email clients differ in
// which one they read.
function setImageSize(img, prop, raw) {
  const n = parseInt(raw, 10);
  if (Number.isFinite(n) && n > 0) {
    img.setAttribute(prop, String(n));
    img.style[prop] = `${n}px`;
  } else {
    img.removeAttribute(prop);
    img.style[prop] = "";
    if (!img.getAttribute("style")) img.removeAttribute("style");
  }
}

const readImageSize = (img, prop) =>
  img.getAttribute(prop) || (parseInt(img.style[prop], 10) || "").toString();

// Takes a wrapper away and leaves what was inside it
function unwrap(el) {
  const parent = el.parentNode;
  if (!parent) return;
  while (el.firstChild) parent.insertBefore(el.firstChild, el);
  parent.removeChild(el);
}

const hasContent = (body) =>
  body.textContent.trim() !== "" || !!body.querySelector("img, table, hr");

/* --------------------------------- editor --------------------------------- */

export function VisualEditor({ value, onChange, height = 400 }) {
  const frameRef = useRef(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const lastHtml = useRef(value || ""); // what the parent already has
  const rangeRef = useRef(null); // last selection inside the editor
  const anchorRef = useRef(null); // link the selection is in
  const imgRef = useRef(null); // image that is selected
  const hist = useRef({ stack: [], index: -1, timer: null });
  const hintTimer = useRef(null);

  const [ready, setReady] = useState(false);
  const [focused, setFocused] = useState(false);
  const [empty, setEmpty] = useState(!value);
  const [fmt, setFmt] = useState({ bold: false, italic: false, underline: false });
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [anchorEl, setAnchorEl] = useState(null);
  const [imgEl, setImgEl] = useState(null);
  const [panel, setPanel] = useState(null); // null | "link" | "color" | "image-edit" | "image-new"
  const [hint, setHint] = useState("");

  const getDoc = () => frameRef.current?.contentDocument || null;
  const getBody = () => getDoc()?.body || null;

  const showHint = (text) => {
    setHint(text);
    clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setHint(""), 3000);
  };

  /* ---- sending changes to the parent ---- */

  const emit = () => {
    const body = getBody();
    if (!body) return;
    const html = hasContent(body) ? body.innerHTML : "";
    setEmpty(!html);
    if (html === lastHtml.current) return;
    lastHtml.current = html;
    onChangeRef.current?.(html);
  };

  /* ---- undo / redo: snapshots of the whole signature, so it also covers image and link edits ---- */

  const syncUndo = (pending = false) => {
    const h = hist.current;
    setCanUndo(pending || h.index > 0);
    setCanRedo(!pending && h.index < h.stack.length - 1);
  };

  const snapshot = () => {
    const body = getBody();
    const h = hist.current;
    h.timer = null;
    if (!body) return;
    const html = body.innerHTML;
    if (h.stack[h.index] !== html) {
      h.stack = h.stack.slice(0, h.index + 1);
      h.stack.push(html);
      if (h.stack.length > HISTORY_LIMIT) h.stack.shift();
      h.index = h.stack.length - 1;
    }
    syncUndo();
  };

  // Typing is grouped: one undo step per pause, not one per letter
  const scheduleSnapshot = () => {
    const h = hist.current;
    clearTimeout(h.timer);
    h.timer = setTimeout(snapshot, 400);
    syncUndo(true);
  };

  const flushSnapshot = () => {
    clearTimeout(hist.current.timer);
    snapshot();
  };

  const clearTargets = () => {
    rangeRef.current = null;
    anchorRef.current = null;
    imgRef.current = null;
    setAnchorEl(null);
    setImgEl(null);
    setPanel((p) => (p === "color" ? p : null));
  };

  const stepHistory = (delta) => {
    flushSnapshot();
    const body = getBody();
    const h = hist.current;
    const next = h.index + delta;
    if (!body || next < 0 || next >= h.stack.length) return;
    h.index = next;
    body.innerHTML = h.stack[next];
    clearTargets(); // the old elements are gone
    emit();
    syncUndo();
  };

  const commit = () => {
    emit();
    flushSnapshot();
  };

  /* ---- selection ---- */

  const refreshFormats = () => {
    const doc = getDoc();
    if (!doc) return;
    const read = (cmd) => {
      try {
        return doc.queryCommandState(cmd);
      } catch {
        return false;
      }
    };
    const next = { bold: read("bold"), italic: read("italic"), underline: read("underline") };
    setFmt((prev) =>
      prev.bold === next.bold && prev.italic === next.italic && prev.underline === next.underline
        ? prev
        : next,
    );
  };

  const onSelectionChange = () => {
    const doc = getDoc();
    const sel = doc?.getSelection();
    if (!sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    if (!doc.body.contains(range.commonAncestorContainer)) return;

    rangeRef.current = range.cloneRange();

    const img = imageInRange(range);
    const anchor = elementOf(img || range.startContainer)?.closest("a") || null;
    imgRef.current = img;
    anchorRef.current = anchor;
    setImgEl(img);
    setAnchorEl(anchor);
    // Selecting an image opens its settings; moving off it closes them
    setPanel((p) => {
      if (img) return "image-edit";
      return p === "image-edit" ? null : p;
    });
    refreshFormats();
  };

  // Puts the cursor back where it was before a toolbar control took the focus
  const focusEditor = () => {
    const doc = getDoc();
    if (!doc) return null;
    frameRef.current.contentWindow.focus();
    doc.body.focus();
    const range = rangeRef.current;
    if (range && doc.body.contains(range.commonAncestorContainer)) {
      const sel = doc.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
    return doc;
  };

  const selectNode = (node) => {
    const doc = getDoc();
    if (!doc) return;
    const range = doc.createRange();
    range.selectNode(node);
    const sel = doc.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  };

  /* ---- toolbar actions ---- */

  const exec = (command, arg = null) => {
    const doc = focusEditor();
    if (!doc) return;
    doc.execCommand(command, false, arg);
    commit();
    refreshFormats();
  };

  const applyColor = (color) => {
    exec("foreColor", color);
    setPanel(null);
  };

  const applyFontSize = (px) => {
    const doc = focusEditor();
    if (!doc) return;
    const sel = doc.getSelection();
    if (!sel || sel.isCollapsed) return showHint("Select some text first");

    // execCommand only knows sizes 1-7, so 7 is used as a marker and then swapped for pixels
    const before = new Set(doc.body.querySelectorAll('font[size="7"], [style*="xxx-large"]'));
    doc.execCommand("fontSize", false, "7");
    doc.body.querySelectorAll('font[size="7"], [style*="xxx-large"]').forEach((el) => {
      if (before.has(el)) return;
      el.removeAttribute("size");
      el.style.fontSize = `${px}px`;
      // a size set further inside would win over the new one
      el.querySelectorAll("[style]").forEach((child) => {
        if (child.style.fontSize) child.style.fontSize = "";
        if (!child.getAttribute("style")) child.removeAttribute("style");
      });
      el.querySelectorAll("font[size]").forEach((child) => child.removeAttribute("size"));
    });
    commit();
  };

  const applyLink = (rawUrl) => {
    const url = cleanUrl(rawUrl);
    if (!url) return showHint("Enter a valid link");
    const doc = focusEditor();
    if (!doc) return;

    const current = anchorRef.current;
    if (current && doc.body.contains(current)) {
      current.setAttribute("href", url);
    } else {
      const sel = doc.getSelection();
      if (!sel || !sel.rangeCount) return showHint("Click in the signature first");

      if (sel.isCollapsed) {
        // nothing selected: the link's own address becomes its text
        const link = doc.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("target", "_blank");
        link.textContent = String(rawUrl).trim();
        const range = sel.getRangeAt(0);
        range.insertNode(link);
        range.setStartAfter(link);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      } else {
        doc.execCommand("createLink", false, url);
        doc.body.querySelectorAll("a").forEach((a) => {
          if (!a.hasAttribute("target") && sel.containsNode(a, true)) {
            a.setAttribute("target", "_blank");
          }
        });
      }
    }
    commit();
    setPanel(null);
  };

  const removeLink = () => {
    const doc = getDoc();
    const current = anchorRef.current;
    if (!doc || !current || !doc.body.contains(current)) return;
    unwrap(current);
    anchorRef.current = null;
    rangeRef.current = null;
    setAnchorEl(null);
    setPanel(null);
    commit();
  };

  const applyImage = ({ src, width, height, alt, link }) => {
    const url = cleanImageUrl(src);
    if (!url) return showHint("Enter the image address (it must start with https://)");
    const href = link.trim() ? cleanUrl(link) : "";
    if (link.trim() && !href) return showHint("Enter a valid link");

    const doc = getDoc();
    if (!doc) return;
    let img = imgRef.current && doc.body.contains(imgRef.current) ? imgRef.current : null;
    const creating = !img;
    if (creating) img = doc.createElement("img");

    img.setAttribute("src", url);
    img.setAttribute("alt", alt.trim());
    setImageSize(img, "width", width);
    setImageSize(img, "height", height);

    if (creating) {
      focusEditor();
      const sel = doc.getSelection();
      let range = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
      if (!range || !doc.body.contains(range.commonAncestorContainer)) {
        range = doc.createRange();
        range.selectNodeContents(doc.body);
      }
      range.collapse(false);
      range.insertNode(img);
    }

    const wrapper = img.closest("a");
    if (href) {
      if (wrapper) {
        wrapper.setAttribute("href", href);
      } else {
        const a = doc.createElement("a");
        a.setAttribute("href", href);
        a.setAttribute("target", "_blank");
        img.parentNode.insertBefore(a, img);
        a.appendChild(img);
      }
    } else if (wrapper && wrapper.childNodes.length === 1) {
      unwrap(wrapper); // link field emptied, and the link held only this image
    }

    commit();
    selectNode(img); // shows the image as selected, with its new values
  };

  const removeImage = () => {
    const doc = getDoc();
    const img = imgRef.current;
    if (!doc || !img || !doc.body.contains(img)) return;
    const wrapper = img.closest("a");
    if (wrapper && wrapper.childNodes.length === 1) wrapper.remove();
    else img.remove();
    clearTargets();
    commit();
  };

  /* ---- wiring the iframe ---- */

  const handleLoad = () => {
    const doc = getDoc();
    const body = doc?.body;
    if (!body) return;

    body.contentEditable = "true";
    body.spellcheck = false;
    body.innerHTML = lastHtml.current;
    try {
      doc.execCommand("styleWithCSS", false, true); // colours as inline CSS, which email clients keep
    } catch {
      /* not supported: the default markup still works */
    }
    Object.assign(hist.current, { stack: [body.innerHTML], index: 0 });

    doc.addEventListener("input", () => {
      emit();
      scheduleSnapshot();
    });
    doc.addEventListener("selectionchange", onSelectionChange);
    doc.addEventListener("click", (e) => {
      const target = e.target;
      if (target.closest?.("a")) e.preventDefault(); // a link is edited here, never followed
      if (target.nodeName === "IMG") selectNode(target);
    });
    doc.addEventListener("keydown", (e) => {
      const key = e.key?.toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (key === "z") {
        e.preventDefault();
        stepHistory(e.shiftKey ? 1 : -1);
      } else if (key === "y") {
        e.preventDefault();
        stepHistory(1);
      }
    });
    const win = frameRef.current.contentWindow;
    win.addEventListener("focus", () => setFocused(true));
    win.addEventListener("blur", () => setFocused(false));

    setReady(true);
  };

  // HTML changed outside this editor (for example in the Code tab)
  useEffect(() => {
    if (!ready) return;
    const next = value || "";
    if (next === lastHtml.current) return;
    const body = getBody();
    if (!body) return;
    body.innerHTML = next;
    lastHtml.current = next;
    setEmpty(!next);
    clearTargets();
    flushSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, ready]);

  useEffect(() => {
    const history = hist.current; // one object for the editor's whole life
    return () => {
      clearTimeout(history.timer);
      clearTimeout(hintTimer.current);
    };
  }, []);

  const togglePanel = (name) => setPanel((p) => (p === name ? null : name));

  const onLinkButton = () => {
    // an image has its own link field in its settings
    if (imgRef.current) return setPanel("image-edit");
    togglePanel("link");
  };

  const onImageButton = () => {
    if (imgRef.current) return setPanel("image-edit");
    togglePanel("image-new");
  };

  return (
    <div
      className={`rounded-xl border bg-white overflow-hidden transition-colors ${
        focused ? "border-orange-500" : "border-[#222]"
      }`}
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-0.5 px-2 py-1.5 border-b border-slate-200 bg-slate-50">
        <ToolButton label="Undo (Ctrl+Z)" onClick={() => stepHistory(-1)} disabled={!canUndo}>
          <MdUndo size={17} />
        </ToolButton>
        <ToolButton label="Redo (Ctrl+Y)" onClick={() => stepHistory(1)} disabled={!canRedo}>
          <MdRedo size={17} />
        </ToolButton>
        <Divider />

        <ToolButton label="Bold" onClick={() => exec("bold")} active={fmt.bold}>
          <MdFormatBold size={17} />
        </ToolButton>
        <ToolButton label="Italic" onClick={() => exec("italic")} active={fmt.italic}>
          <MdFormatItalic size={17} />
        </ToolButton>
        <ToolButton label="Underline" onClick={() => exec("underline")} active={fmt.underline}>
          <MdFormatUnderlined size={17} />
        </ToolButton>
        <Divider />

        <select
          value=""
          onChange={(e) => e.target.value && applyFontSize(Number(e.target.value))}
          aria-label="Font size"
          title="Font size"
          className="h-7 rounded-md border border-slate-200 bg-white px-1.5 text-[12px] text-slate-600 outline-none cursor-pointer hover:border-orange-300"
        >
          <option value="">Size</option>
          {FONT_SIZES.map((s) => (
            <option key={s} value={s}>
              {s} px
            </option>
          ))}
        </select>
        <ToolButton label="Text colour" onClick={() => togglePanel("color")} active={panel === "color"}>
          <MdFormatColorText size={17} />
        </ToolButton>
        <Divider />

        <ToolButton
          label={anchorEl ? "Edit link" : "Add link"}
          onClick={onLinkButton}
          active={panel === "link" || (!!anchorEl && !imgEl)}
        >
          <MdInsertLink size={17} />
        </ToolButton>
        <ToolButton
          label={imgEl ? "Image settings" : "Add image"}
          onClick={onImageButton}
          active={panel === "image-edit" || panel === "image-new"}
        >
          <MdImage size={17} />
        </ToolButton>
        <Divider />

        <ToolButton label="Clear formatting" onClick={() => exec("removeFormat")}>
          <MdFormatClear size={17} />
        </ToolButton>

        {hint && (
          <span role="status" className="ml-auto pr-1 text-[12px] font-medium text-amber-600">
            {hint}
          </span>
        )}
      </div>

      {/* Settings row of the control that is open */}
      {panel === "color" && (
        <PanelRow onClose={() => setPanel(null)}>
          <span className="text-[12px] font-medium text-slate-500">Text colour</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                title={c}
                aria-label={`Colour ${c}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applyColor(c)}
                style={{ background: c }}
                className="h-6 w-6 rounded-md border border-slate-300 hover:scale-110 transition-transform"
              />
            ))}
            <CustomColor onPick={applyColor} />
          </div>
        </PanelRow>
      )}

      {panel === "link" && (
        <LinkPanel
          anchor={anchorEl}
          onApply={applyLink}
          onRemove={removeLink}
          onClose={() => setPanel(null)}
        />
      )}

      {(panel === "image-edit" || panel === "image-new") && (
        <ImagePanel
          img={panel === "image-edit" ? imgEl : null}
          onApply={applyImage}
          onRemove={removeImage}
          onClose={() => setPanel(null)}
        />
      )}

      {/* The signature itself */}
      <div className="relative">
        <iframe
          ref={frameRef}
          title="Signature visual editor"
          srcDoc={SHELL}
          onLoad={handleLoad}
          style={{ width: "100%", height, border: 0, display: "block", background: "#fff" }}
        />
        {ready && empty && (
          <div className="pointer-events-none absolute left-4 top-4 right-4 text-[13px] text-slate-400">
            Type your signature here, or paste one copied from an email. If you have the HTML,
            use the Code tab.
          </div>
        )}
      </div>

      <div className="px-3 py-1.5 border-t border-slate-200 bg-slate-50 text-[11.5px] text-slate-500">
        Click any text to change it. Click an image to change its picture, size or link.
      </div>
    </div>
  );
}

/* ------------------------------ toolbar pieces ------------------------------ */

function ToolButton({ label, onClick, active = false, disabled = false, children }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      // keeps the cursor and the selection inside the signature
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`h-7 w-7 inline-flex items-center justify-center rounded-md transition-colors ${
        disabled
          ? "text-slate-300 cursor-default"
          : active
            ? "bg-orange-100 text-orange-700"
            : "text-slate-600 hover:bg-slate-200"
      }`}
    >
      {children}
    </button>
  );
}

const Divider = () => <span className="mx-1 h-4 w-px bg-slate-300" />;

// The browser's own colour picker. The colour is applied once, when the picker is closed:
// React's onChange would fire for every step of a drag inside it.
function CustomColor({ onPick }) {
  const inputRef = useRef(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  useEffect(() => {
    const input = inputRef.current;
    const handle = () => onPickRef.current(input.value);
    input.addEventListener("change", handle);
    return () => input.removeEventListener("change", handle);
  }, []);

  return (
    <label className="ml-1 flex items-center gap-1.5 text-[12px] text-slate-500 cursor-pointer">
      Custom
      <input
        ref={inputRef}
        type="color"
        defaultValue="#ea580c"
        aria-label="Custom colour"
        className="h-6 w-8 cursor-pointer rounded border border-slate-300 bg-white p-0"
      />
    </label>
  );
}

function PanelRow({ onClose, children }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 border-b border-slate-200 bg-orange-50/40">
      {children}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        title="Close"
        className="ml-auto h-6 w-6 inline-flex items-center justify-center rounded-md text-slate-400 hover:bg-slate-200 hover:text-slate-600"
      >
        <MdClose size={15} />
      </button>
    </div>
  );
}

const fieldCls =
  "h-8 rounded-md border border-slate-300 bg-white px-2 text-[12.5px] text-slate-800 outline-none focus:border-orange-500";
const applyCls =
  "h-8 rounded-md bg-orange-600 px-3 text-[12.5px] font-semibold text-white hover:bg-orange-700";
const removeCls =
  "h-8 rounded-md border border-slate-300 bg-white px-3 text-[12.5px] font-medium text-rose-600 hover:bg-rose-50";

function Field({ label, children }) {
  return (
    <label className="flex items-center gap-1.5 text-[12px] font-medium text-slate-500">
      {label}
      {children}
    </label>
  );
}

function LinkPanel({ anchor, onApply, onRemove, onClose }) {
  const [url, setUrl] = useState("");

  // follows the cursor: shows the address of whichever link it is in
  useEffect(() => {
    setUrl(anchor?.getAttribute("href") || "");
  }, [anchor]);

  const submit = (e) => {
    e.preventDefault();
    onApply(url);
  };

  return (
    <PanelRow onClose={onClose}>
      <form onSubmit={submit} className="flex flex-1 flex-wrap items-center gap-2">
        <Field label={anchor ? "Link address" : "New link"}>
          <input
            autoFocus
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://… , an email address or a phone number"
            aria-label="Link address"
            className={`${fieldCls} w-[340px] max-w-full`}
          />
        </Field>
        <button type="submit" className={applyCls}>
          {anchor ? "Update link" : "Add link"}
        </button>
        {anchor && (
          <button type="button" onClick={onRemove} className={removeCls}>
            Remove link
          </button>
        )}
      </form>
    </PanelRow>
  );
}

function ImagePanel({ img, onApply, onRemove, onClose }) {
  const [form, setForm] = useState({ src: "", width: "", height: "", alt: "", link: "" });
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => {
    setForm(
      img
        ? {
            src: img.getAttribute("src") || "",
            width: readImageSize(img, "width"),
            height: readImageSize(img, "height"),
            alt: img.getAttribute("alt") || "",
            link: img.closest("a")?.getAttribute("href") || "",
          }
        : { src: "", width: "", height: "", alt: "", link: "" },
    );
  }, [img]);

  const submit = (e) => {
    e.preventDefault();
    onApply(form);
  };

  return (
    <PanelRow onClose={onClose}>
      <form onSubmit={submit} className="flex flex-1 flex-wrap items-center gap-x-3 gap-y-2">
        <Field label="Image address">
          <input
            autoFocus={!img}
            value={form.src}
            onChange={(e) => set({ src: e.target.value })}
            placeholder="https://…"
            aria-label="Image address"
            className={`${fieldCls} w-[300px] max-w-full`}
          />
        </Field>
        <Field label="Width">
          <input
            type="number"
            min="1"
            value={form.width}
            onChange={(e) => set({ width: e.target.value })}
            placeholder="auto"
            aria-label="Image width in pixels"
            className={`${fieldCls} w-[72px]`}
          />
        </Field>
        <Field label="Height">
          <input
            type="number"
            min="1"
            value={form.height}
            onChange={(e) => set({ height: e.target.value })}
            placeholder="auto"
            aria-label="Image height in pixels"
            className={`${fieldCls} w-[72px]`}
          />
        </Field>
        <Field label="Opens link">
          <input
            value={form.link}
            onChange={(e) => set({ link: e.target.value })}
            placeholder="optional"
            aria-label="Link the image opens"
            className={`${fieldCls} w-[220px] max-w-full`}
          />
        </Field>
        <Field label="Description">
          <input
            value={form.alt}
            onChange={(e) => set({ alt: e.target.value })}
            placeholder="optional"
            aria-label="Image description"
            className={`${fieldCls} w-[150px] max-w-full`}
          />
        </Field>
        {/* the buttons get a row of their own, so they stay together at any width */}
        <div className="flex w-full items-center gap-2">
          <button type="submit" className={applyCls}>
            {img ? "Update image" : "Add image"}
          </button>
          {img && (
            <button type="button" onClick={onRemove} className={removeCls}>
              Remove image
            </button>
          )}
        </div>
      </form>
    </PanelRow>
  );
}
