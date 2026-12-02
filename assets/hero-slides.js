/* Home page Slideshow: the slides, in the order they show. Edit this file to change them;
   the layout lives in assets/slideshow.js and assets/slideshow.css. How-to: README, "How to edit the slideshow".

   Each slide:
     id          short unique name
     tag         small pill above the headline; tagStyle { bg, color } recolours it; tagIcon 'dot' or 'play'
     title       headline. The first slide's headline is the page's main heading (h1).
                 titleCycle: words that take turns at the end of the headline (first slide only)
     text        the paragraph under the headline
     background  any CSS background (a colour or gradient)
     ink         'light' = white text (dark backgrounds), 'dark' = navy text (light backgrounds)
     media       optional full-slide picture or video behind everything:
                   { type: 'image', src: 'assets/slides/x.jpg', alt: '' }
                   { type: 'video', src: 'assets/slides/x.mp4', poster: 'assets/slides/x.jpg' }
                 mediaOpacity (0 to 1) fades it over the background colour
     side        right-hand visual (hidden on phones and tablets):
                   { type: 'illustration', name: 'charger' }   names: charger, phone, buds, battery, case, watch, cable
                   { type: 'image', src, alt }
                   { type: 'video', src, poster }
                   { type: 'placeholder', title, note, play: true }
                   { type: 'floating', icons: [...], chips: [...] }
     badge       optional round yellow badge { big, small }
     ctas        buttons: { label, href, style } with style 'light', 'outline', 'whatsapp' or 'navy'

   Keep [BRACKETED] text until the store sends the real details. */
(function () {
  var WA = 'https://wa.me/94741354166';

  window.TeleStoreSlides = [
    {
      id: 'welcome',
      tag: 'Island-wide delivery within 48 hours',
      tagIcon: 'dot',
      title: 'Accessories, made',
      titleCycle: ['simple', 'genuine', 'yours'],
      text: 'Genuine chargers, cables, earbuds, cases and power banks, plus the latest iPhones and Android phones. Add everything you need to your cart and get one bill on WhatsApp.',
      background: 'radial-gradient(ellipse 40% 22% at 72% 12%,rgba(255,255,255,.75) 0%,rgba(255,255,255,0) 70%), linear-gradient(180deg,#5d9fdc 0%,#7eb6e8 55%,#c4e0f7 100%)',
      ink: 'dark',
      // When the sky photo arrives: media: { type: 'image', src: 'assets/slides/sky.jpg', alt: '' }, mediaOpacity: 0.35,
      media: null,
      side: {
        type: 'floating',
        icons: ['buds', 'charger', 'battery', 'case', 'watch'],
        chips: ['[WARRANTY PERIOD] warranty', 'Delivered in 48 hours', 'Island-wide delivery']
      },
      ctas: [
        { label: 'Shop accessories', href: '/accessories', style: 'navy' },
        { label: 'Order on WhatsApp', href: WA, style: 'whatsapp' }
      ]
    },
    {
      id: 'offer-chargers',
      tag: 'Limited-time offer',
      tagStyle: { bg: '#ffe066', color: '#7a2e00' },
      title: '[OFFER]% off chargers & cables',
      text: 'Fast chargers, USB-C and Lightning cables, car chargers and more. Valid until [OFFER END DATE], while stocks last.',
      // first stop darkened from #e8590c so white text passes 4.5:1
      background: 'linear-gradient(120deg,#c4470a 0%,#d6336c 60%,#ae3ec9 100%)',
      ink: 'light',
      media: null,
      side: { type: 'illustration', name: 'charger' },
      badge: { big: '[X]%', small: 'OFF' },
      ctas: [
        { label: 'Shop the offer', href: '/accessories', style: 'light' },
        { label: 'Order on WhatsApp', href: WA, style: 'whatsapp' }
      ]
    },
    {
      id: 'new-arrival',
      tag: 'Just arrived',
      title: '[NEW MODEL] now in store',
      text: 'Brand new, with [WARRANTY PERIOD] warranty. Add a case and screen guard in the same order.',
      background: 'linear-gradient(135deg,#3b2a8f 0%,#5f3dc4 45%,#1c7ed6 100%)',
      ink: 'light',
      media: null,
      side: { type: 'illustration', name: 'phone' },
      ctas: [
        { label: 'See iPhones', href: '/iphone', style: 'light' },
        { label: 'See Android', href: '/android', style: 'outline' }
      ]
    },
    {
      id: 'short-video',
      tag: 'Watch',
      tagIcon: 'play',
      title: '[SHORT VIDEO TITLE]',
      text: 'Unboxings, new stock and in-store moments. Short clips play here on their own, with no sound.',
      background: 'linear-gradient(135deg,#087f5b 0%,#0b7285 55%,#1864ab 100%)',
      ink: 'light',
      media: null,
      // When the clip arrives: side: { type: 'video', src: 'assets/slides/clip.mp4', poster: 'assets/slides/clip.jpg' },
      side: { type: 'placeholder', title: '[YOUR SHORT VIDEO]', note: 'MP4, 10–20 seconds, 16:9', play: true },
      ctas: [
        { label: 'Shop what you see', href: '/products', style: 'light' },
        { label: 'Order on WhatsApp', href: WA, style: 'whatsapp' }
      ]
    },
    {
      id: 'news-delivery',
      tag: 'News',
      title: 'Island-wide delivery in 48 hours',
      text: 'Order today and we deliver anywhere in Sri Lanka within 48 hours, with [WARRANTY PERIOD] warranty on every item.',
      // middle and end stops darkened from #1c7ed6 / #15aabf so white text passes 4.5:1
      background: 'linear-gradient(135deg,#1864ab 0%,#1971c2 50%,#0b7d91 100%)',
      ink: 'light',
      media: null,
      side: { type: 'placeholder', title: '[OFFER OR NEWS IMAGE]', note: 'JPG or PNG, 1600 × 1000' },
      ctas: [
        { label: 'Start shopping', href: '/products', style: 'light' },
        { label: 'Order on WhatsApp', href: WA, style: 'whatsapp' }
      ]
    }
  ];
})();
