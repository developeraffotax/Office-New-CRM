// Works out what an uploaded recording really is from its first bytes, so the
// file name and type sent by the browser never have to be trusted.

const text = (buffer, start, end) => buffer.toString("latin1", start, end);

/**
 * @param {Buffer} buffer
 * @returns {{ ext: string, mime: string } | null} null when it is not a format we accept
 */
export function detectAudioFormat(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  // WebM (Chrome, Edge, Firefox recordings) starts with the EBML header
  if (buffer.readUInt32BE(0) === 0x1a45dfa3) return { ext: "webm", mime: "audio/webm" };

  // Ogg (older Firefox recordings)
  if (text(buffer, 0, 4) === "OggS") return { ext: "ogg", mime: "audio/ogg" };

  // MP4 (Safari recordings): the first box is "ftyp"
  if (text(buffer, 4, 8) === "ftyp") return { ext: "mp4", mime: "audio/mp4" };

  // WAV
  if (text(buffer, 0, 4) === "RIFF" && text(buffer, 8, 12) === "WAVE") {
    return { ext: "wav", mime: "audio/wav" };
  }

  return null;
}
