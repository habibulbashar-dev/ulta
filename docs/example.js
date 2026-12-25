/* Made-up Bangla comments for the example. The second set has Anger and Sadness exchanged on purpose. */
window.example = (() => {
  const say = {
    joy: ["খুব ভালো লাগলো", "আজ অনেক আনন্দ হলো", "হাসতে হাসতে শেষ", "দারুণ একটা কাজ হয়েছে", "মনটা ভরে গেল খুশিতে", "অসাধারণ সুন্দর হয়েছে", "অনেক শুভকামনা রইলো", "সবাই মিলে মজা করলাম"],
    sadness: ["মনটা খুব খারাপ", "চোখে পানি চলে এলো", "খুব কষ্ট পেলাম", "মাকে অনেক মনে পড়ে", "কান্না থামাতে পারছি না", "বুকটা খালি লাগে", "এত দুঃখ আর সয় না", "একা একা বসে আছি"],
    anger: ["এদের শাস্তি চাই", "মাথা গরম হয়ে গেল", "চোরের দল সব খেয়ে ফেললো", "এমন ফালতু কাজ মানা যায় না", "লজ্জা থাকা উচিত তোমাদের", "মিথ্যা কথা বলা বন্ধ করো", "সব দালাল এক হয়েছে", "এই অন্যায় আর সহ্য করবো না"],
    fear: ["খুব ভয় লাগছে", "রাতে একা থাকতে ভয় পাই", "হাত পা কাঁপছে আতঙ্কে", "কি হবে ভেবে ঘুম আসে না", "বিপদ হতে পারে সাবধান", "ভূমিকম্পে আতঙ্কিত হয়ে গেলাম", "অন্ধকারে গা ছমছম করে", "দুশ্চিন্তায় আছি খুব"]
  };
  const A = { open: ["ভাই", "সত্যি বলছি", "আজকে", "ভিডিওটা দেখে", "খবরটা শুনে", "আপু"], close: ["", "কি বলবো", "বুঝলেন", "এখনও", "সবাই জানে"] };
  const B = { open: ["বন্ধুরা", "গতকাল থেকে", "এই পোস্ট পড়ে", "আসলে", "ঘটনাটা দেখে", "কি আর বলি"], close: ["", "ভাবা যায়", "সকাল থেকে", "আর কিছু না", "এটাই কথা"] };
  const make = (style, seed, names) => {
    const r = Ulta.random(seed), pick = a => a[Math.floor(r() * a.length)], moods = Object.keys(say), rows = [];
    for (let i = 0; i < 600; i++) {
      const m = moods[i % 4], said = r() < 0.12 ? pick(moods) : m;
      rows.push([[pick(style.open), pick(say[said]), r() < 0.3 ? pick(say[said]) : "", pick(style.close)].filter(Boolean).join(" "), names[m]]);
    }
    return { header: ["comment", "emotion"], rows };
  };
  return {
    trusted: () => make(A, 3, { joy: "Joy", sadness: "Sadness", anger: "Anger", fear: "Fear" }),
    checked: () => make(B, 5, { joy: "Joy", sadness: "Anger", anger: "Sadness", fear: "Fear" })
  };
})();
