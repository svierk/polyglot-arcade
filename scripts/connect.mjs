#!/usr/bin/env node
/**
 * Stores where each UI bundle game lives on its record, so every surface can
 * launch, embed or return to it:
 *
 *   React games    App_Url__c = Pixel Cabinet URL, Embed_Path__c = /embed
 *                  (the hub launches the cabinet, the Arcade Game Host LWC
 *                  embeds it)
 *   Angular games  App_Url__c = Polyglot Arcade hub URL
 *                  (the Arcade Game Host LWC links back to the hub lobby)
 *
 * Internal UI bundle URLs are org-specific; the platform exposes them as the
 * StartUrl of the app's AppMenuItem.
 *
 * Then it connects the headless surface: it activates the Polyglot Arcade MCP
 * server, creates the External Client App for the sign-in if the org still
 * accepts one, and prints the server URL and OAuth client ID an MCP client such
 * as Claude needs to render the HXL widgets.
 *
 * Usage: node scripts/connect.mjs [--target-org <alias>]
 */
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MCP_SERVER = "polyglotArcade";
const MCP_OAUTH_SETTINGS = "polyglotArcadeMcp_glbloauth";
const SIGN_IN_FOLDERS = [
  "externalClientApps",
  "extlClntAppGlobalOauthSets",
  "extlClntAppOauthPolicies",
  "extlClntAppOauthSettings",
  "extlClntAppPolicies"
];

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const BUNDLES = [
  {
    app: "pixelCabinet",
    label: "Pixel Cabinet",
    framework: "React",
    embedPath: "/embed"
  },
  {
    app: "polyglotArcade",
    label: "Polyglot Arcade",
    framework: "Angular",
    embedPath: null
  }
];

const args = process.argv.slice(2);
const orgIndex = args.findIndex((a) => a === "--target-org" || a === "-o");
const orgArgs = orgIndex >= 0 ? ["--target-org", args[orgIndex + 1]] : [];

function sf(argv, options = {}) {
  const out = execFileSync("sf", [...argv, ...orgArgs, "--json"], {
    encoding: "utf8",
    ...options
  });
  return JSON.parse(out).result;
}

const menuItems = sf([
  "data",
  "query",
  "--query",
  `SELECT Name, StartUrl FROM AppMenuItem WHERE Name IN (${BUNDLES.map((b) => `'${b.app}'`).join(", ")})`
]).records;

for (const bundle of BUNDLES) {
  const startUrl = menuItems.find((item) => item.Name === bundle.app)?.StartUrl;
  if (!startUrl) {
    console.error(
      `${bundle.label} app not found. Deploy the project first (npm run setup).`
    );
    process.exit(1);
  }
  console.log(`${bundle.label} URL: ${startUrl}`);

  const games = sf([
    "data",
    "query",
    "--query",
    `SELECT Id, Name FROM Arcade_Game__c WHERE Framework__c = '${bundle.framework}'`
  ]).records;
  const values = bundle.embedPath
    ? `App_Url__c='${startUrl}' Embed_Path__c='${bundle.embedPath}'`
    : `App_Url__c='${startUrl}'`;
  for (const game of games) {
    sf([
      "data",
      "update",
      "record",
      "--sobject",
      "Arcade_Game__c",
      "--record-id",
      game.Id,
      "--values",
      values
    ]);
    console.log(
      `  ${game.Name}: App URL${bundle.embedPath ? " and embed path" : ""} set`
    );
  }
}

// The headless surface. An MCP server is activated by its McpServerAccess
// record; its metadata has no active flag.
const server = sf([
  "data",
  "query",
  "--use-tooling-api",
  "--query",
  `SELECT Id FROM McpServerDefinition WHERE DeveloperName = '${MCP_SERVER}'`
]).records[0];
if (!server) {
  console.error(
    "Polyglot Arcade MCP server not found. Deploy the project first (npm run setup)."
  );
  process.exit(1);
}
const access = sf([
  "data",
  "query",
  "--use-tooling-api",
  "--query",
  `SELECT Id, Active FROM McpServerAccess WHERE McpServerId = '${server.Id}'`
]).records[0];
if (!access) {
  sf([
    "data",
    "create",
    "record",
    "--use-tooling-api",
    "--sobject",
    "McpServerAccess",
    "--values",
    `DeveloperName=${MCP_SERVER} MasterLabel='Polyglot Arcade' Active=true McpServerId=${server.Id}`
  ]);
} else if (!access.Active) {
  sf([
    "data",
    "update",
    "record",
    "--use-tooling-api",
    "--sobject",
    "McpServerAccess",
    "--record-id",
    access.Id,
    "--values",
    "Active=true"
  ]);
}

// The server URL contains the org's My Domain: the host without
// .my.salesforce.com, with dots as slashes. MCP clients then sign in at the
// org's own login page. Setup shows the same URL under MCP Servers.
const { instanceUrl } = sf(["org", "display"]);
const myDomain = new URL(instanceUrl).hostname
  .replace(/\.my\.salesforce\.com$/, "")
  .replaceAll(".", "/");
const serverUrl = `https://api.salesforce.com/platform/mcp/v1/d/${myDomain}/custom/${MCP_SERVER}`;

/**
 * The OAuth client ID is the consumer key the platform generated for the
 * External Client App. It is a public identifier, not a secret. The retrieve
 * runs outside the project so source tracking stays untouched.
 */
function readClientId() {
  const retrieveDir = mkdtempSync(join(tmpdir(), "polyglot-arcade-eca-"));
  try {
    sf(
      [
        "project",
        "retrieve",
        "start",
        "--metadata",
        `ExtlClntAppGlobalOauthSettings:${MCP_OAUTH_SETTINGS}`,
        "--target-metadata-dir",
        retrieveDir,
        "--unzip"
      ],
      { cwd: retrieveDir }
    );
    const file = readdirSync(retrieveDir, { recursive: true }).find((path) =>
      String(path).endsWith(".ecaGlblOauth")
    );
    return file
      ? readFileSync(join(retrieveDir, String(file)), "utf8").match(
          /<consumerKey>([^<]+)<\/consumerKey>/
        )?.[1]
      : undefined;
  } finally {
    rmSync(retrieveDir, { recursive: true, force: true });
  }
}

/**
 * Deploys the External Client App from a temporary project, because the
 * .forceignore keeps it out of the main deploy. Returns false if the org
 * rejects the MCP scope: Salesforce accepts no new apps with it since December
 * 2026, while existing ones keep working until December 8, 2027.
 */
function createSignInApp() {
  const project = mkdtempSync(join(tmpdir(), "polyglot-arcade-signin-"));
  try {
    const target = join(project, "force-app", "main", "default");
    for (const folder of SIGN_IN_FOLDERS) {
      cpSync(
        join(ROOT, "force-app", "main", "default", folder),
        join(target, folder),
        { recursive: true }
      );
    }
    const { sourceApiVersion } = JSON.parse(
      readFileSync(join(ROOT, "sfdx-project.json"), "utf8")
    );
    writeFileSync(
      join(project, "sfdx-project.json"),
      JSON.stringify({
        packageDirectories: [{ path: "force-app", default: true }],
        sourceApiVersion
      })
    );
    sf(
      [
        "project",
        "deploy",
        "start",
        "--source-dir",
        "force-app",
        "--ignore-conflicts" // the temporary project has no source tracking history
      ],
      { cwd: project, stdio: ["ignore", "pipe", "ignore"] }
    );
    return true;
  } catch (error) {
    if (`${error.stdout}`.includes("MCP OAuth scope")) return false;
    throw error;
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
}

// An app the org already has stays untouched: it could not be created again.
let clientId = readClientId();
const signInAvailable = Boolean(clientId) || createSignInApp();
if (signInAvailable && !clientId) clientId = readClientId();

console.log(`Polyglot Arcade MCP server: active`);
console.log(`  Server URL:       ${serverUrl}`);
if (signInAvailable) {
  console.log(
    `  OAuth client ID:  ${clientId ?? "(see External Client App Manager → Polyglot Arcade MCP)"}`
  );
  console.log(
    "  In Claude: Customize → Connectors → Add custom connector, paste both, then ask"
  );
  console.log(
    '  "Who is this week\'s arcade champion?" A new External Client App can take up to 30 minutes to work.'
  );
} else {
  console.log(
    "  OAuth client ID:  none - this org accepts no new External Client App with the MCP scope."
  );
  console.log(
    "  To connect Claude, register it as an agent in the Headless Toolkit app first:"
  );
  console.log(
    "  https://svierk.github.io/polyglot-arcade/deploy/#register-claude"
  );
  console.log("  Everything else in the arcade works without it.");
}
