---
description: Upgrade an org that runs an older version of Polyglot Arcade - the setup keeps all scores, plus the leftovers of older versions to remove by hand.
---

# Upgrade

Setup is safe to run again and keeps all scores, whatever version you come from:

```bash
git pull && npm install
npm run setup -- --target-org my-org
```

It deploys what is new, adds missing games, updates the existing ones by their **Game Key** and stores the UI bundle URLs again. Coming from v0.8.0 or earlier, it also adds the field **Arcade Key** to Account and the showcase Account **Pixel Pioneers Inc.**, linked from the hub lobby.

Coming from v1.0.x, it turns on the Headless Experience Layer beta - read its terms in **Setup → Headless Experience Layer Settings** first - and adds the [headless surface](/architecture/headless): the Apex tools, the HXL widgets and the MCP server. Claude signs in through [a registered agent](/deploy/#register-claude). The permission set gains access to the two tool classes. At the end, the setup prints what Claude needs to [connect](/deploy/#connect-claude).

Coming from v1.1.x, the org needs API version 68.0 (Winter '27), and the setup adds the [Arcade Host](/architecture/headless#the-arcade-host-in-lightning) if the org has Agentforce. A scratch org gets Agentforce only when it is created. To get the agent there, create a new one from `config/project-scratch-def.json`, and connect Claude again, because the MCP server URL and the OAuth client ID are different in every org. A new org also needs [a registered agent](/deploy/#register-claude) for the sign-in.

Coming from v1.2.0, there is nothing to do. The setup no longer assigns the licence _Agentforce (Default)_ and `CopilotSalesforceUser`, because the agent does not need them. Existing assignments can stay.

Coming from v1.3.0 or earlier with Claude connected, run `npm run connect -- --target-org my-org` and compare the server URL with the one in your connector. The new URL contains the org's My Domain (`/v1/d/...`). Salesforce may retire the older one, so add the connector again with the new URL. The client ID stays the same.

## Leftovers of older versions

Two leftovers the setup cannot remove for you:

- **v0.4.0 or earlier:** the Arcade Break Room is replaced by the Arcade Floor app. Delete its tab and page after the setup (the current permission set no longer references the tab). If you added the Break Room tab to another app's navigation or to a profile, remove it there first, otherwise the delete fails.

  ```bash
  sf project delete source -o my-org -m CustomTab:Arcade_Break_Room -m FlexiPage:Arcade_Break_Room --no-prompt
  ```

- **v0.2.0:** the host LWC is now called **Arcade Game Host** (`arcadeGameHost`). If you placed the old **Pixel Cabinet Host** on other pages, it keeps working there until you replace it with the new host (its **Cabinet URL** property is now called **App URL**) and delete it.

`npm run connect:cabinet` is gone since v0.6.0; use `npm run connect`, or let `npm run setup` do it.

The [releases](https://github.com/svierk/polyglot-arcade/releases) list what changed in each version.
