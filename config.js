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

  // Resume page. This page is public, so leave out phone numbers, home addresses and references.
  resume: {
    name: "Chandler MacKenzie",
    headline: "Emmy-Nominated Digital Producer",
    summary: "Emmy-nominated Digital Video Producer with over 8 years of experience delivering high-impact sports and broadcast content for industry leaders like ESPN. Expert in end-to-end digital production, live control room environments, and advanced graphics systems, including the Ross Video family, TriCaster, and 3Play. A proven collaborator and creative strategist skilled at driving multi-platform audience engagement, managing cross-functional production crews, and elevating brand storytelling from live game-day broadcasts to flagship digital features.",
    email: "admin@nightpeakstudio.com",
    experience: [
      {
        role: "Digital Video Assoc. Producer",
        company: "ESPN",
        dates: "2018 – Present",
        text: "I am responsible for creating, editing, and producing digital video content for ESPN’s various platforms, including the website, app, and social media channels. Helped to launch featured in-app project - SC4U, nominated for Sports Emmy in 2026.",
      },
      {
        role: "Production Assistant",
        company: "Lax Sports Network",
        dates: "2018",
        text: "I helped run graphics on Ross XPression for LSN’s daily studio shows, along with formed a graphics package that is used every weekend for their game day broadcasts. I also helped form short-form videos (called snackables) that appear as in-house advertising and commercials.",
      },
      {
        role: "Student Production Assistant",
        company: "Univ. of NH",
        dates: "2015 – 2018",
        text: "Served as the lead graphics producer utilizing the Ross Video family of products, TriCaster, and 3Play to direct high-end visual elements for live collegiate broadcasts. In this role, managed the creation of daily and weekly digital video content for UNH’s official social media platforms and YouTube channels to drive brand engagement. Additionally, directed in-house videoboard productions for hockey and football games, collaborating closely with a cross-functional team of 10–15 crew members to deliver a seamless, high-energy fan experience.",
      },
      {
        role: "Production Assistant",
        company: "NHPBS",
        dates: "Jan 2018 – May 2018",
        text: "Semester-long internship editing segments for NHPBS’ flagship show, Our Hometown. Graphics operator/camera operator/director for NHPBS’ Spring Auction lasting three days. Traveled to sites to help set up filming locations for various TV programs. Professionally credited on two shows as both a segment editor and a production assistant.",
      },
    ],
    awards: [
      { title: "SC4U (AI Driven Highlights)", detail: "Nominated for Sports Emmy in 2026" },
    ],
    skills: [
      "Adobe Premiere Pro, After Effects, Photoshop",
      "Ross Video Systems (XPression)",
      "TriCaster & 3Play Platforms",
      "Live Broadcast Switching",
      "Graphics Playout & Design",
      "Camera & Control Room Operations",
      "Digital Video Editing",
      "Multi-Platform Content Creation",
      "Motion Graphics & Branding",
      "Production Crew Collaboration",
    ],
    education: [
      { title: "Bachelor of Arts, Communication", detail: "University of New Hampshire", dates: "2015 – 2018" },
      { title: "Electronic Journalism Arts", detail: "Lyndon State College", dates: "2014" },
    ],
  },

  // Blog. Use the domain of a public WordPress.com site.
  wordpress: {
    siteDomain: "very-deer-lady.wpcomstaging.com",
    perPage: 9,
  },
};
