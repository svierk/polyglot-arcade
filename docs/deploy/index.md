---
description: Deploy Polyglot Arcade to a scratch org or any existing org with one command - prerequisites, the preflight check, what npm run setup does, how to connect Claude to the headless surface and how to ask the Arcade Host in Lightning.
---

# Set up an org

One command deploys the arcade, connects its surfaces and seeds the games. It runs in a scratch org, a Developer Edition or a sandbox.

## Prerequisites

- An org on **Winter '27** or later with Salesforce Multi-Framework - a scratch org, a Developer Edition or a sandbox
- For the microfrontend: a **Hyperforce** org with **English** as the default language (requirements of `lightning-ui-embedding`)
- **Salesforce Edge Network** enabled in My Domain, so the UI bundles open from the App Launcher (scratch orgs get it from the scratch org definition)
- For the headless surface: the **Headless Experience Layer** beta and **hosted MCP servers**, both part of Winter '27. The setup turns HXL on, which accepts its beta terms for the org - read them first in **Setup → Headless Experience Layer Settings**
- Optional, for the Arcade Host: **Agentforce** in the org. Scratch orgs get it from the scratch org definition. Without it, the setup skips the agent and everything else works
- [Salesforce CLI](https://developer.salesforce.com/tools/salesforcecli) and **Node.js 26**

`npm run setup` checks the org against this list before it deploys and prints a hint for every gap. The check only warns: an org without English as the default language still runs the hub and the cabinet, only embedding fails. Run it on its own with:

```bash
npm run preflight -- --target-org my-org
```

## Option A: Scratch org

```bash
git clone https://github.com/svierk/polyglot-arcade.git
cd polyglot-arcade
npm install

sf org create scratch -f config/project-scratch-def.json -a polyglot-arcade -v <your-dev-hub> -y 7
npm run setup -- --target-org polyglot-arcade
```

The scratch org definition sets English as the language and enables the Edge Network, the Headless Experience Layer and Agentforce.

## Option B: Any existing org

```bash
git clone https://github.com/svierk/polyglot-arcade.git
cd polyglot-arcade
npm install

sf org login web -a my-org        # Developer Edition, sandbox, ...
npm run setup -- --target-org my-org
```

## What the setup does

`npm run setup` shows the steps it is about to run (confirm with Enter, or pass `--yes` to skip the picker) and then:

1. **Preflight** - checks the API version, Multi-Framework, the headless prerequisites, Agentforce, default language, Hyperforce and Edge Network
2. **Build** - installs and builds both UI bundles
3. **Deploy** - turns on the Headless Experience Layer, then deploys the metadata, including the reports and the dashboard, the HXL widgets and the MCP server
4. **Permission set** - assigns Polyglot Arcade Player to you
5. **Data** - upserts the five games by their **Game Key** and the showcase Account **Pixel Pioneers Inc.** by its **Arcade Key**. Existing records are updated in place, so their scores survive
6. **Connect** - stores the org-specific UI bundle URLs (read from their App Launcher entries) on the game records: the Pixel Cabinet URL and its `/embed` route on the React games, so the hub can launch them and the host LWC can embed them, and the hub URL on the Angular games, so the host LWC can link back to the lobby. Then it activates the MCP server, creates the External Client App **Polyglot Arcade MCP** for the sign-in if the org still accepts one, and prints the server URL and OAuth client ID
7. **Agent** - publishes the [Arcade Host](/architecture/headless#the-arcade-host-in-lightning) if its Agent Script changed, activates it and gives you access. An org without Agentforce is skipped with a message
8. **GraphQL** - fetches the org's GraphQL schema and generates the types of both UI bundles

The Snake needs no connect step: its Vercel URL ships with the seed data, and the CSP Trusted Site `Snake_Vercel` lets Lightning frame it.

`npm run connect -- --target-org my-org` and `npm run agent -- --target-org my-org` run those steps on their own, and `--skip-<step>` leaves a step out:

```bash
node scripts/org-setup.mjs --help
```

## Play

Open **Polyglot Arcade** from the App Launcher - the lobby launches every game. The Lightning side lives in the **Arcade Floor** app:

- the **Snake** tab with the embedded Snake and its leaderboard,
- the **Dashboards** tab with the Arcade Floor dashboard,
- the **Accounts** tab: every Account opens on the **Arcade Account** page with the embedded cabinet, and the list view **Arcade Accounts** shows the showcase Account **Pixel Pioneers Inc.** Rounds played there count for the Account. The hub lobby links its page from Block Drop and Pellet Chase.

## Connect Claude {#connect-claude}

The [headless surface](/architecture/headless) answers in Claude (claude.ai and the desktop app). The connect step prints what Claude needs:

```
Polyglot Arcade MCP server: active
  Server URL:       https://api.salesforce.com/platform/mcp/v1/d/<my-domain>/scratch/custom/polyglotArcade
  OAuth client ID:  3MVG9...
```

::: tip No client ID?
Since December 2026, Salesforce accepts no new External Client App with the MCP scope. In a new org the connect step prints `OAuth client ID:  none`: [register Claude as an agent](#register-claude) first. An app from before keeps working until December 8, 2027. The setup leaves it untouched - do not delete it, because it cannot be created again.
:::

1. In Claude, open **Customize → Connectors → Add custom connector**, enter a name and the **Server URL**.
2. Under OAuth client choose **Use your own OAuth client**, paste the **OAuth client ID** and leave the secret empty. For a registered agent, enter its consumer key and consumer secret.
3. Click **Connect** and log in to the org as a player - someone with the Polyglot Arcade Player permission set.
4. Ask _"Who is this week's arcade champion?"_ or _"Show my arcade player card."_

The URL contains your org's My Domain, so every org has its own. Setup shows it too, under **MCP Servers**. A new External Client App can take up to 30 minutes before sign-in works. With an External Client App from before December 2026, ChatGPT and Slackbot connect the same way, after their callback URL is added to it (**Setup → External Client App Manager → Polyglot Arcade MCP → OAuth Settings**).

### Register Claude as an agent {#register-claude}

Salesforce creates the sign-in app when you register an agent in the **Headless Toolkit** app.

1. Give yourself access: `sf org assign permset -n HeadlessToolkitManage -o my-org`. Players do not need it.
2. Open **Headless Toolkit** from the App Launcher, choose **Register an agent** and enter a name.
3. Choose **On a provider's server** for claude.ai and the desktop app, or **On a user's local machine** for an agent that signs in on your computer.
4. Keep **With Salesforce (OAuth)** and enter the redirect URL: `https://claude.ai/api/mcp/auth_callback` for claude.ai. A local agent takes only a `localhost` address.
5. Optionally pick **Polyglot Arcade Player** as the permission set, and choose **Don't assign a scope**.
6. Open the agent under **Agent Identity** and copy its **Consumer Key**, for claude.ai also the **Consumer Secret**.

Checked in a scratch org in December 2026 with a local agent: sign-in, tools and widgets work, also for a player with only the Polyglot Arcade Player permission set. The claude.ai connector itself was not tried with a registered agent yet. In production, Salesforce requires usage-based billing for this, see [its setup guide](https://developer.salesforce.com/docs/platform/hosted-mcp-servers/guide/setup-overview.html).

## Ask the Arcade Host {#ask-the-arcade-host}

In an org with Agentforce, open the **Arcade Floor** app and click the **Agentforce** icon in the header. The [Arcade Host](/architecture/headless#the-arcade-host-in-lightning) opens in the panel. The first time, Salesforce shows two short notes to confirm. Then ask _"Who is this week's arcade champion?"_ or _"Show my player card."_

## Optional steps

- **More players:** assign the permission set to other users.

  ```bash
  sf org assign permset -n polyglotArcade_Access -b <username> -o my-org
  ```

- **The Arcade Host for more players:** it needs **Arcade Host Access** on top of the player's permission set. This is verified in scratch orgs. In another type of org, check whether Salesforce requires a licence for your users.

  ```bash
  sf org assign permset -n arcadeHost_Access -b <username> -o my-org
  ```

- **Games on Account pages in other apps:** **Arcade Account** is the Account page only in Arcade Floor. Assign it to other apps in Lightning App Builder, or add **Arcade Game Host** (any game, including Snake) and **Arcade Leaderboard** to your own Account page. Both pick up the record ID automatically, and the leaderboard shows only that Account's rounds.

Something does not work? See [Troubleshooting](/deploy/troubleshooting). Coming from an older version? See [Upgrade](/deploy/upgrade).
