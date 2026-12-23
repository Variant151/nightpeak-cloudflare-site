window.NIGHTPEAK_CONFIG = {
  brand: {
    name: "NIGHTPEAK STUDIO",
    tagline: "Stories after dark. Ideas beyond the horizon.",
    logoUrl: "assets/images/logo-nightpeak-studio.png",
    contactUrl: "mailto:admin@nightpeakstudio.com"
  },

  banner: {
    enabled: true,
    text: "NIGHTPEAK STUDIO — Stories after dark. Ideas beyond the horizon.",
    ctaLabel: "Watch Reels →",
    ctaUrl: "video.html"
  },

  // Upload Web BG.mp4 to Cloudflare R2 or Pages (e.g. https://media.nightpeakstudio.com/web-bg.mp4)
  bgVideo: {
    url: "https://media.nightpeakstudio.com/web_bg_v1%20(2160p).mp4",
    poster: "",
    scope: "site", // "site" (full page) or "hero" (Home hero card only)
    overlayOpacity: 0.72
  },

  // WordPress.com Free Headless Blog CMS (set Site Privacy to Public in WordPress.com)
  wordpress: {
    siteDomain: "very-deer-lady.wpcomstaging.com",
    perPage: 9
  },

  // Add landscape (16:9) or vertical (9:16) videos. Supports direct MP4 URLs or YouTube links!
  videos: [
    {
      type: "landscape",
      featured: true,
      title: "Featured Landscape Showreel",
      subtitle: "Drop your Cloudflare R2/Pages MP4 URL or a YouTube link into config.js.",
      tag: "16:9 LANDSCAPE",
      duration: "2:45",
      src: "",
      poster: ""
    },
    {
      type: "vertical",
      featured: true,
      title: "LeSean McCoy's Blizzard Flashback",
      tag: "9:16 EDIT",
      duration: "0:33",
      src: "https://media.nightpeakstudio.com/MCCOY%20CONVERTED%209x16%20rev2.mp4",
      poster: ""
    },
    {
      type: "vertical",
      featured: true,
      title: "Studio Short",
      tag: "9:16 REEL",
      duration: "0:35",
      src: "",
      poster: ""
    },
    {
      type: "landscape",
      featured: false,
      title: "Landscape Edit #2",
      subtitle: "Widescreen storytelling, color grading, and sound design.",
      tag: "16:9 LANDSCAPE",
      duration: "3:18",
      src: "",
      poster: ""
    },
    {
      type: "landscape",
      featured: false,
      title: "Landscape Edit #3",
      subtitle: "Fast-paced highlight cut crafted for YouTube and web.",
      tag: "16:9 LANDSCAPE",
      duration: "1:52",
      src: "",
      poster: ""
    }
  ],

  // Add as many websites as you want — each opens straight to the Live Site or GitHub Repo
  websites: [
    {
      title: "Nightpeak Studio",
      tag: "CLOUDFLARE + WP",
      description: "My personal portfolio and showcase, displaying landscape and vertical video, web projects and my own experiences in a blog.",
      image: "",
      liveUrl: "https://nightpeakstudio.com",
      repoUrl: "https://github.com/variant151/nightpeak-cloudflare-site"
    },
    {
      title: "Liberty Ascent",
      tag: "Website and Platform",
      description: "Liberty Ascent is a platform and resource hub for those questioning just how eligible they may be for public assistance programs. It is a project I built myself, and is in constant development.",
      image: "",
      liveUrl: "https://example.com",
      repoUrl: "https://github.com/"
    },
    {
      title: "Website Project #3",
      tag: "SIDE PROJECT",
      description: "Clean, fast web build—click Live Site to try it out or View Repo to explore the codebase.",
      image: "",
      liveUrl: "https://example.com",
      repoUrl: "https://github.com/"
    },
  ]
};
