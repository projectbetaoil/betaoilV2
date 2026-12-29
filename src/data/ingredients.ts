// ส่วนประกอบต่อ 1 แคปซูล (800 มก.) ตามฉลากหลังกล่อง (ล็อต BT0096)
// หน้าเว็บเขียนได้แค่ "ส่วนประกอบ/แหล่งที่มา" ห้ามเขียนผลต่อร่างกาย (กฎโฆษณาอาหาร อย. 2569)
// facts = ข้อเท็จจริงของ "วัตถุดิบ" (องค์ประกอบ วิธีผลิต) จากแหล่งอ้างอิง ไม่ใช่ผลของสินค้า
//   ห้ามใส่คำว่า ลด/ดูแล/บำรุง/ป้องกัน/รักษา หรือชื่อโรค อวัยวะ ไขมันในเลือด ความดัน
//   ถ้าจะบอกหน้าที่ต่อร่างกาย ต้องเป็นข้อความที่ได้เลข ฆอ. แล้วเท่านั้น
// src = เลขแหล่งอ้างอิงใน sources ด้านล่าง (แสดงท้ายหน้า /ingredients/)
export const sources = [
  { title: 'Nutritional comparison of edible oils (Table 6)', publisher: 'Statistics Canada', url: 'https://www150.statcan.gc.ca/n1/pub/96-325-x/2007000/t/10778t6-eng.htm' },
  { title: 'Canola oil fat chart', publisher: 'Canola Council of Canada', url: 'https://www.canolacouncil.org/media/514518/canolainfo_fat_chart_2016.pdf' },
  { title: 'Phytosterols in rice bran and their health benefits (Liu et al., 2023)', publisher: 'Frontiers in Nutrition 10:1287405', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10600523/' },
  { title: 'Vitamin C: Fact Sheet for Consumers', publisher: 'NIH Office of Dietary Supplements', url: 'https://ods.od.nih.gov/factsheets/VitaminC-Consumer/' },
  { title: 'Vitamin E: Fact Sheet for Consumers', publisher: 'NIH Office of Dietary Supplements', url: 'https://ods.od.nih.gov/factsheets/VitaminE-Consumer/' },
  { title: 'Trade standard applying to olive oils and olive pomace oils (COI/T.15/NC No 3 Rev. 22)', publisher: 'International Olive Council', url: 'https://www.internationaloliveoil.org/wp-content/uploads/2026/07/COI-T.15NC-No.-3Rev.-22-_TRADE-STANDARD-REV-22_EN.pdf' },
  { title: 'Comparison of γ-oryzanol contents in crude rice bran oils (Yoshie et al., 2009)', publisher: 'Journal of Oleo Science 58(10):511–518', url: 'https://www.jstage.jst.go.jp/article/jos/58/10/58_10_511/_article' },
  { title: 'Vitamin E: Fact Sheet for Health Professionals', publisher: 'NIH Office of Dietary Supplements', url: 'https://ods.od.nih.gov/factsheets/VitaminE-HealthProfessional/' },
  { title: 'Ornithine (HMDB0000214)', publisher: 'Human Metabolome Database', url: 'https://www.hmdb.ca/metabolites/HMDB0000214' },
  { title: 'L-arginine', publisher: 'MedlinePlus, U.S. National Library of Medicine', url: 'https://medlineplus.gov/druginfo/natural/875.html' },
  { title: 'Phytosterols', publisher: 'Linus Pauling Institute, Oregon State University', url: 'https://lpi.oregonstate.edu/mic/dietary-factors/phytochemicals/phytosterols' },
  { title: 'ผลงาน วว. คว้ารางวัลเวที Silicon Valley International Inventions Festival 2025 (12 ส.ค. 2568)', publisher: 'สถาบันวิจัยวิทยาศาสตร์และเทคโนโลยีแห่งประเทศไทย (วว.)', url: 'https://www.tistr.or.th/PressCenter/highlight/18804/' },
];

export const ingredients = [
  { slug: 'canola-oil', name: 'น้ำมันคาโนลาธรรมชาติ', short: 'น้ำมันคาโนลา', en: 'Natural Canola Oil', mg: 200,
    summary: 'น้ำมันที่บีบจากเมล็ดของต้นคาโนลา (พืชดอกสีเหลือง) มีไขมันชนิดที่แข็งตัวง่ายน้อย',
    from: 'เมล็ดคาโนลา', tag: 'ไขมันอิ่มตัวน้อย',
    facts: [
      { t: 'มีไขมันอิ่มตัว (ชนิดที่แข็งตัวง่าย) ราว 7%', note: 'น้อยกว่าน้ำมันพืชที่ใช้ทำอาหารทั่วไป', src: [0] },
      { t: 'มีโอเมก้า 3 ราว 9%', note: 'ร่างกายสร้างโอเมก้า 3 เองไม่ได้ ต้องได้จากอาหาร', src: [1] },
    ] },
  { slug: 'olive-oil', name: 'น้ำมันมะกอกธรรมชาติ', short: 'น้ำมันมะกอก', en: 'Ordinary Virgin Olive Oil', mg: 200,
    summary: 'น้ำมันที่บีบจากผลมะกอก ไม่ใช้สารเคมี',
    from: 'ผลมะกอก', tag: 'บีบจากผล ไม่ใช้สารเคมี',
    facts: [
      { t: 'มีไขมันไม่อิ่มตัวเชิงเดี่ยวราว 74%', note: 'เป็นไขมันชนิดหลักของน้ำมันมะกอก', src: [0] },
      { t: 'เกรด Virgin ได้จากผลมะกอกด้วยวิธีทางกลหรือทางกายภาพเท่านั้น', note: 'ผ่านแค่การล้าง ตกตะกอน ปั่นแยก และกรอง ไม่ใช้สารเคมีสกัด (มาตรฐานสภามะกอกนานาชาติ)', src: [5] },
    ] },
  { slug: 'rice-bran-oil', name: 'น้ำมันรำข้าวธรรมชาติ', short: 'น้ำมันรำข้าว', en: 'Natural Rice Bran Oil', mg: 109,
    summary: 'น้ำมันที่ได้จากรำข้าว ซึ่งก็คือเปลือกชั้นในของเมล็ดข้าว',
    from: 'รำข้าว (เยื่อหุ้มเมล็ดข้าว)', tag: 'มีแกมมาออริซานอล',
    facts: [
      { t: 'น้ำมันรำข้าวดิบมี “แกมมาออริซานอล” ราว 1.3–1.8%', note: 'สารที่พบตามธรรมชาติในรำข้าว ไม่ค่อยพบในน้ำมันชนิดอื่น', src: [6] },
      { t: 'มีไขมันทั้ง 3 แบบในสัดส่วนใกล้เคียงกัน', note: 'อิ่มตัวราว 22% ไม่อิ่มตัวเชิงเดี่ยวราว 41% และเชิงซ้อนราว 37%', src: [2] },
    ] },
  { slug: 'rice-extract', name: 'สารสกัดจากข้าว', short: 'สารสกัดจากข้าว', en: 'Rice Extract', mg: 10,
    summary: 'สารที่สกัดออกมาจากข้าว',
    from: 'โปรตีนในรำข้าวหอมมะลิและข้าวหอมนิล', tag: 'งานวิจัย วว. · รางวัลนวัตกรรม',
    // ที่มาตามเอกสารของผู้จัดจำหน่าย (src/data/design.ts → tour) ต้องมีหนังสือถ่ายทอดเทคโนโลยี/ใบรางวัลเป็นหลักฐาน
    facts: [
      { t: 'ย่อยโปรตีนในรำข้าวหอมมะลิและข้าวหอมนิลให้เป็นชิ้นเล็กๆ ที่เรียกว่า “เปปไทด์”', note: 'เปปไทด์คือโปรตีนสายสั้นๆ', src: [11] },
      { t: 'ต่อยอดจากงานวิจัยของ วว.', note: 'สถาบันวิจัยวิทยาศาสตร์และเทคโนโลยีแห่งประเทศไทย ถ่ายทอดเทคโนโลยีการผลิตเชิงพาณิชย์ให้บริษัท โฮปฟูล จำกัด และได้เหรียญเงินจากเวที Silicon Valley International Inventions Festival 2025 ที่สหรัฐอเมริกา', src: [11] },
    ] },
];

// ที่มาภาพ wheel-vitamin-c: ภาพถ่ายโดย Fran Pencliffe (ส้มบนต้น) และ Maria Klichik (ส้มผ่าซีกมีฟอง) จาก Unsplash (ใช้เชิงพาณิชย์ได้ฟรี https://unsplash.com/license) ประกอบด้วย design-reference/vitamin-c/compose.py
// ส่วนประกอบสำคัญอื่นตามฉลาก (ไม่มีหน้าแยก) · img = รูปใน public/images/design/ingredients/ · fact = ข้อเท็จจริงทั่วไปของสารนั้น
export const others = [
  { name: 'กรดแอสคอร์บิก (100%)', en: 'Ascorbic Acid', title: 'วิตามินซี', mg: 30, plain: 'วิตามินซี', img: 'wheel-vitamin-c', fact: 'ละลายในน้ำ ร่างกายสร้างเองไม่ได้ ต้องได้จากอาหาร', src: [3] },
  { name: 'ดี แอล-แอลฟา-โทโคเฟอริลแอซีเทต (50%)', en: 'DL-Alpha-Tocopheryl Acetate', title: 'วิตามินอี', mg: 5, plain: 'วิตามินอี', img: 'wheel-vitamin-e', fact: 'ละลายในไขมัน พบมากในน้ำมันพืช ถั่ว และเมล็ดพืช · บนฉลากเป็นวิตามินอีแบบสังเคราะห์ (DL) ในรูป “แอซีเทต” ซึ่งทำให้เก็บได้นานขึ้น', src: [4, 7] },
  { name: 'แอล-อาร์จีนีน ไฮโดรคลอไรด์', en: 'L-Arginine Hydrochloride', title: 'แอล-อาร์จีนีน', mg: 5, plain: 'กรดอะมิโน (หน่วยย่อยของโปรตีน)', img: 'wheel-l-arginine', fact: 'กรดอะมิโนที่ใช้สร้างโปรตีน พบในอาหารโปรตีน เช่น เนื้อสัตว์ ปลา และนม', src: [9] },
  { name: 'แอล-ออร์นิทีน ไฮโดรคลอไรด์', en: 'L-Ornithine Hydrochloride', title: 'แอล-ออร์นิทีน', mg: 5, plain: 'กรดอะมิโน (ไม่ได้ใช้สร้างโปรตีน)', img: 'wheel-l-ornithine', fact: 'กรดอะมิโนที่ไม่ได้ใช้สร้างโปรตีน ร่างกายสร้างได้เองจากอาร์จีนีน', src: [8] },
  { name: 'ไฟโตสเตอรอล', en: 'Phytosterol', title: 'ไฟโตสเตอรอล', mg: 2, plain: 'สารที่มีตามธรรมชาติในพืช', img: 'wheel-phytosterol', fact: 'พบมากในน้ำมันพืชที่ไม่ผ่านการกลั่น ถั่ว เมล็ดพืช ธัญพืชไม่ขัดสี และพืชตระกูลถั่ว', src: [10] },
];

// ส่วนประกอบที่ไม่สำคัญ (เปลือกซอฟต์เจล)
export const inactive = [
  { name: 'เจลาติน', en: 'Edible Gelatin', mg: 100, plain: 'เนื้อเปลือกซอฟต์เจล' },
  { name: 'กลีเซอรีน', en: 'Glycerin', mg: 100, plain: 'ทำให้เปลือกซอฟต์เจลนิ่ม' },
  { name: 'น้ำบริสุทธิ์', en: 'Purified Water', mg: 34, plain: 'ส่วนหนึ่งของเปลือกซอฟต์เจล' },
];
