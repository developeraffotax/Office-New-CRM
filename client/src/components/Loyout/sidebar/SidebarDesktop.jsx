import React from "react";
import { AiOutlineMenuFold, AiOutlineMenuUnfold } from "react-icons/ai";
import SidebarMenu from "./SidebarMenu";

export default function SidebarDesktop(props) {
  const {
    items,
    active,
    onNavigate,
    hide = false,
    setHide,
    isSettingsOpen,
    setIsSettingsOpen,
  } = props;

  // The collapse button sits in its own footer under the scrolling menu, so
  // menu rows never run underneath it.
  return (
    <aside
  className={`zoom-out relative hidden md:flex md:flex-col h-full py-2 bg-[#f9f9f9] border-r transition-[width] duration-200 ease-in-out ${
    hide ? "w-[5rem]" : "w-[12rem]"
  }`}
>
      <div className="relative w-full flex-1 min-h-0 py-2 overflow-y-auto message">
        

        <SidebarMenu
          items={items}
          active={active}
          onNavigate={onNavigate}
          compact={hide}
          isSettingsOpen={isSettingsOpen}
          setIsSettingsOpen={setIsSettingsOpen}
        />

      </div>

      {/* Footer: the button's icon lines up with the menu's icon column
          (ml-[9px] in the open sidebar, centred in the collapsed rail). */}
      <div
        className={`shrink-0 w-full px-2 pt-1 flex ${
          hide ? "justify-center" : "justify-start"
        }`}
      >
        <button
          type="button"
          onClick={() => setHide?.(!hide)}
          className={`flex items-center justify-center h-7 w-7 rounded-md hover:bg-white transition-colors ${
            hide ? "" : "ml-[9px]"
          }`}
          aria-label={hide ? "Expand sidebar" : "Collapse sidebar"}
          title={hide ? "Expand sidebar" : "Collapse sidebar"}
        >
          {hide ? (
            <AiOutlineMenuUnfold className="h-5 w-5 cursor-pointer hover:text-orange-600" />
          ) : (
            <AiOutlineMenuFold className="h-5 w-5 cursor-pointer hover:text-orange-600" />
          )}
        </button>
      </div>
    </aside>
  );
}
