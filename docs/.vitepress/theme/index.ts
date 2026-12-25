import DefaultTheme from "vitepress/theme";
import { h } from "vue";
import ImageZoom from "./components/ImageZoom.vue";
import MermaidDiagram from "./components/MermaidDiagram.vue";
import SiteBackground from "./components/SiteBackground.vue";
import TeaserMarquee from "./components/TeaserMarquee.vue";
import "./custom.css";
import "./raised.css";

export default {
  extends: DefaultTheme,
  // The living background is behind every page (SiteBackground.vue), and the
  // screenshots of a page open in a zoomable overlay (ImageZoom.vue).
  Layout: () =>
    h(DefaultTheme.Layout, null, {
      "layout-top": () => h(SiteBackground),
      "layout-bottom": () => h(ImageZoom)
    }),
  enhanceApp({ app }) {
    // Target of the ```mermaid fence hook in config.mts.
    app.component("MermaidDiagram", MermaidDiagram);
    // Used by docs/games.md - the lobby's pixel art, imported from the hub.
    app.component("TeaserMarquee", TeaserMarquee);
  }
};
