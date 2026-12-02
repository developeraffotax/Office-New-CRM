import "../mcp/env.js";
import { google } from "googleapis";
import fs from "node:fs";
import path from "node:path";

const json = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
const keyFile = process.env.GOOGLE_SERVICE_ACCOUNT_FILE;

if (!json && !keyFile) {
  throw new Error("Google service account credentials are missing.");
}

const credentials = json
  ? JSON.parse(json)
  : JSON.parse(fs.readFileSync(path.resolve(keyFile), "utf8"));

const auth = new google.auth.GoogleAuth({
  ...(json
    ? { credentials }
    : { keyFile: path.resolve(keyFile) }),

  scopes: [
    "https://www.googleapis.com/auth/drive.readonly",
  ],
});

const drive = google.drive({
  version: "v3",
  auth,
});

const docUrl =
  "https://docs.google.com/open?id=1oQz38rHOuHPehogjePtso8tYR1jp-UWT4Tou3m7S9Fs";

function extractGoogleFileId(link) {
  const url = new URL(link);

  return (
    url.searchParams.get("id") ||
    url.pathname.match(/\/d\/([^/]+)/)?.[1] ||
    null
  );
}

async function test() {
  const fileId = extractGoogleFileId(docUrl);

  if (!fileId) {
    throw new Error("Could not extract Google Doc ID.");
  }

  console.log("Service account:", credentials.client_email);
  console.log("Document ID:", fileId);

  try {
    const response = await drive.files.get({
      fileId,
      supportsAllDrives: true,
      fields: "id,name,mimeType,trashed,webViewLink",
    });

    console.log("\nGoogle Drive access successful!");
    console.log(response.data);
  } catch (error) {
    console.error("\nGoogle Drive access failed!");
    console.error("Status:", error.response?.status);
    console.error(
      "Error:",
      error.response?.data?.error?.message || error.message
    );
  }
}

await test();