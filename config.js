// Once the site is published from the control center (media.nightpeakstudio.com/control), it is edited there and
// this file is only the starting point and the fallback.
// Edit this file to change site content. Open index.html?design=1 to preview brand and background changes.
window.NIGHTPEAK_CONFIG = {
  // Header, footer, and contact link
  brand: {
    name: "Nightpeak Studio",
    tagline: "Stories after dark. Ideas beyond the horizon.",
    logoUrl: "assets/images/logo-mark-144.webp",
    contactUrl: "mailto:owl@nightpeakstudio.com",
  },

  // A thin announcement strip above the menu. Set enabled to true when there is news.
  banner: {
    enabled: false,
    text: "Stories after dark. Ideas beyond the horizon.",
    ctaLabel: "Watch reels",
    ctaUrl: "video",
  },

  // Videos uploaded on the video host's /studio page appear on the site by themselves and
  // take priority over the background and matching titles below. Leave empty to turn this off.
  videoLibraryUrl: "https://media.nightpeakstudio.com/library.json",

  // Use a direct MP4 URL. Leave url empty to turn the background video off.
  bgVideo: {
    url: "https://media.nightpeakstudio.com/videos/background-20261224.mp4",
    poster: "https://media.nightpeakstudio.com/stills/background-20261224.jpg",
    scope: "site", // "site" for the full page, or "hero" for the home hero card
    overlayOpacity: 0.51, // Higher values darken the video.
  },

  // Video page. Paste a direct MP4 URL into src, or leave it empty to keep the card off the site.
  // Landscape cards also accept YouTube links.
  // Add homepageTitle to one vertical reel to give it a player on the home page.
  // The featured landscape card plays beside it.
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

  // "Who's behind it" on the home page. The credits beside it come from the resume below.
  about: "I’m Chandler MacKenzie, an Emmy-nominated digital producer with over eight years in sports and broadcast. Nightpeak Studio is where my own edits, websites and stories live.",

  // "What I do" on the home page.
  work: [
    {
      title: "Video editing",
      text: "Highlights, short features and vertical reels, cut for the web, apps and social.",
      items: ["Premiere Pro, After Effects, Photoshop", "Motion graphics and branding", "Widescreen and 9:16"],
      linkLabel: "Watch the video work",
      linkUrl: "video",
    },
    {
      title: "Live broadcast",
      text: "Graphics and control room work for studio shows, game days and live events.",
      items: ["Ross XPression, TriCaster, 3Play", "Live switching", "Graphics playout and design"],
      linkLabel: "See the experience",
      linkUrl: "resume",
    },
    {
      title: "Websites",
      text: "Sites and web apps designed and built from scratch, then kept in active development.",
      items: ["Portfolio and studio sites", "Lookup tools and calculators", "Hosting on Cloudflare"],
      linkLabel: "See the websites",
      linkUrl: "websites",
    },
  ],

  // Business page, and the "For businesses" part of the home page.
  business: {
    title: "Websites and tools for working businesses",
    intro: "I repair and rebuild websites, and build the forms, quote requests and customer portals behind them, for contractors, shops and service companies in Connecticut and New Hampshire.",
    home: "Website repair, rebuilds and custom tools for contractors, shops and service companies in Connecticut and New Hampshire.",
    services: [
      { title: "Website repair", text: "For sites that broke, slowed down or stopped being looked after.", items: ["Broken pages, forms and links", "Pages that don’t work on phones", "Security warnings and slow loading"] },
      { title: "Website rebuild", text: "A new site around what customers ask you for most.", items: ["Services, towns served and contact up front", "Readable on a phone in a truck", "Set up for search results"] },
      { title: "Estimate and quote forms", text: "Guided questions, so a request arrives with what you need to price it.", items: ["Different questions for each kind of job", "Photos and measurements included", "Urgent jobs marked"] },
      { title: "Customer portals", text: "One place for requests, appointments, updates and reminders.", items: ["Customers check progress themselves", "Your office works from one list", "Service reminders by date"] },
      { title: "Automation", text: "Fewer things copied by hand between email, paper and spreadsheets.", items: ["Requests sorted as they arrive", "Spreadsheets filled in for you", "Lookup tools and calculators"] },
      { title: "Video and photos", text: "Pictures of your real work, from a background in sports and broadcast production.", items: ["Short videos of your work", "Clips sized for web and social", "Graphics that match your site"] },
    ],
    tools: true,
    toolsTitle: "Try the tools",
    toolsIntro: "Three working samples. Fill one in as your customer would and watch what reaches you.",
    packagesTitle: "Packages",
    packagesIntro: "Starting points. Your price depends on the work, and you get it in writing before anything begins.",
    prices: true,
    packages: [
      { name: "Website check", price: "$99", text: "I go through your site and write down what is broken, what is costing you customers and what to fix first." },
      { name: "Website rebuild", price: "From $750", text: "A modern site with your services, area and contact details, built for phones first." },
      { name: "Custom tool", price: "From $1,250", text: "One estimate form, quote request, size picker or calculator, fitted to how you price work." },
      { name: "Website and tool", price: "From $2,000", text: "A rebuilt site with one custom tool as part of it." },
      { name: "Customer portal", price: "From $3,500", text: "Requests, appointments, updates and reminders, with a private side for your office." },
      { name: "Care", price: "$99 to $299 a month", text: "Updates, small changes, backups and someone to call when something looks wrong." },
    ],
    steps: [
      { title: "You tell me what’s wrong", text: "Send the form below or an email. Rough notes are fine." },
      { title: "I look and write it up", text: "You get what I found, what I suggest and a price in writing." },
      { title: "I build, you try it", text: "You use a private copy on your own phone before anyone else sees it." },
      { title: "It goes live", text: "I move it over, check it, and stay on for upkeep if you want that." },
    ],
    questions: [
      { q: "Do I need a new website to get a tool like these?", a: "No. A form or portal can be added to the site you have, or live at its own address that you link to." },
      { q: "Can you work with what I already use?", a: "Usually. Tell me what you use for scheduling, invoices or email, and I’ll say what can be connected before you spend anything." },
      { q: "Where are you?", a: "Connecticut. Most of the work is done remotely, for businesses in Connecticut, New Hampshire and the rest of New England." },
      { q: "Who owns the site when it’s done?", a: "You do. Your domain, your content and your accounts stay in your name." },
    ],
    form: true,
    formTitle: "Tell me what you need",
    formIntro: "A few lines are enough. If something is broken, say what you see and when it started.",
  },

  // Where the Business page's form sends requests. They show up in the control center, under Business.
  enquiryUrl: "https://media.nightpeakstudio.com/enquiry",

  // Websites page and home page list. Add one entry per project. image, status, points and links are optional.
  websites: [
    {
      title: "Nightpeak Studio",
      tag: "Portfolio and studio",
      status: "Live",
      image: "assets/images/site-nightpeak.webp",
      points: ["Videos publish from a private upload studio", "Built-in blog with its own editor", "Runs on Cloudflare"],
      description: "My personal portfolio and showcase, displaying landscape and vertical video, web projects and my own experiences in a blog.",
      liveUrl: "https://nightpeakstudio.com",
      repoUrl: "https://github.com/variant151/nightpeak-cloudflare-site",
    },
    {
      title: "Liberty Ascent",
      tag: "Website and platform",
      status: "Private beta",
      image: "assets/images/site-liberty-ascent.webp",
      points: ["Connecticut benefits screener", "Benefits cliff calculator", "Civic resource library"],
      description: "Liberty Ascent is a platform and resource hub for those questioning just how eligible they may be for public assistance programs. It is a project I built myself, and is in constant development.",
      liveUrl: "https://libertyascent.org",
      repoUrl: "https://github.com/Variant151/Liberty-Ascent",
    },
    {
      title: "CurbCode",
      tag: "For small app development",
      status: "In development, not public yet",
      image: "assets/images/site-curbcode.svg",
      points: ["Zoning lookup that starts with an address", "Municipal agenda monitor"],
      description: "Address-first local zoning lookup and predictive municipal agenda monitor",
      liveUrl: "", // Not open to the public yet (Dec 2026). Add the address when it is.
      repoUrl: "", // https://github.com/Variant151/Curb-Code is private, so visitors can't open it.
    },
  ],

  // Resume page. This page is public, so leave out phone numbers, home addresses and references.
  resume: {
    name: "Chandler MacKenzie",
    headline: "Emmy-Nominated Digital Producer",
    summary: "Emmy-nominated Digital Video Producer with over 8 years of experience delivering high-impact sports and broadcast content for industry leaders like ESPN. Expert in end-to-end digital production, live control room environments, and advanced graphics systems, including the Ross Video family, TriCaster, and 3Play. A proven collaborator and creative strategist skilled at driving multi-platform audience engagement, managing cross-functional production crews, and elevating brand storytelling from live game-day broadcasts to flagship digital features.",
    email: "owl@nightpeakstudio.com",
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

};
