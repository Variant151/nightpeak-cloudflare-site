// Edit this file to change site content. Open index.html?design=1 to preview brand and background changes.
window.NIGHTPEAK_CONFIG = {
  // Header, footer, and contact link
  brand: {
    name: "NIGHTPEAK STUDIO",
    tagline: "Stories after dark. Ideas beyond the horizon.",
    logoUrl: "assets/images/logo-nightpeak-studio-108.webp",
    contactUrl: "mailto:admin@nightpeakstudio.com",
  },

  banner: {
    enabled: true,
    text: "NIGHTPEAK STUDIO — Stories after dark. Ideas beyond the horizon.",
    ctaLabel: "Watch Reels →",
    ctaUrl: "video.html",
  },

  // Videos uploaded on the video host's /studio page appear on the site by themselves and
  // take priority over the background and matching titles below. Leave empty to turn this off.
  videoLibraryUrl: "https://media.nightpeakstudio.com/library.json",

  // Use a direct MP4 URL. Leave url empty to turn the background video off.
  bgVideo: {
    url: "https://media.nightpeakstudio.com/videos/background-20261224.mp4",
    poster: "https://media.nightpeakstudio.com/stills/background-20261224.jpg",
    scope: "site", // "site" for the full page, or "hero" for the home hero card
    overlayOpacity: 0.46, // Higher values darken the video.
  },

  // Video page. Paste a direct MP4 URL into src, or leave it empty for a placeholder.
  // Landscape cards also accept YouTube links. The first featured landscape and first two vertical cards appear at the top.
  // Add homepageTitle to one vertical reel to give it a player on the home page.
  videos: [
    {
      title: "Featured Landscape Showreel",
      src: "",
      type: "landscape",
      featured: true,
      subtitle: "Drop your Cloudflare R2/Pages MP4 URL or a YouTube link into config.js.",
      duration: "2:45",
    },
    {
      title: "LeSean McCoy Flashback",
      homepageTitle: "McCoy 9:16 Edit",
      src: "https://media.nightpeakstudio.com/videos/lesean-mccoy-flashback-20261224.mp4",
      poster: "https://media.nightpeakstudio.com/stills/lesean-mccoy-flashback-20261224.jpg",
      type: "vertical",
      duration: "0:33",
    },
    {
      title: "Studio Short",
      src: "",
      type: "vertical",
      duration: "0:35",
    },
    {
      title: "Landscape Edit #2",
      src: "",
      type: "landscape",
      subtitle: "Widescreen storytelling, color grading, and sound design.",
      duration: "3:18",
    },
    {
      title: "Landscape Edit #3",
      src: "",
      type: "landscape",
      subtitle: "Fast-paced highlight cut crafted for YouTube and web.",
      duration: "1:52",
    },
  ],

  // Websites page. Add one entry per project. Image and link fields are optional.
  websites: [
    {
      title: "Nightpeak Studio",
      tag: "CLOUDFLARE + WP",
      description: "My personal portfolio and showcase, displaying landscape and vertical video, web projects and my own experiences in a blog.",
      liveUrl: "https://nightpeakstudio.com",
      repoUrl: "https://github.com/variant151/nightpeak-cloudflare-site",
    },
    {
      title: "Liberty Ascent",
      tag: "Website and Platform",
      description: "Liberty Ascent is a platform and resource hub for those questioning just how eligible they may be for public assistance programs. It is a project I built myself, and is in constant development.",
      liveUrl: "https://example.com",
      repoUrl: "https://github.com/",
    },
    {
      title: "Website Project #3",
      tag: "SIDE PROJECT",
      description: "Clean, fast web build—click Live Site to try it out or View Repo to explore the codebase.",
      liveUrl: "https://example.com",
      repoUrl: "https://github.com/",
    },
  ],

  // Blog. Use the domain of a public WordPress.com site.
  wordpress: {
    siteDomain: "very-deer-lady.wpcomstaging.com",
    perPage: 9,
  },
};
