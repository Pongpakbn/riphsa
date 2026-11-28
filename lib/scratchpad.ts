// โน้ตด่วน (scratchpad) — เก็บใน localStorage ของเครื่องนี้
// ใช้ร่วมระหว่างหน้าคลัง (ตัวแก้ไข) กับ AppShell (จุดบอกว่ามีโน้ตค้าง บนเมนู "จดด่วน" ของทุกหน้า)
export const SCRATCHPAD_KEY = "riphsa:scratchpad"
export const SCRATCHPAD_MAX = 10_000

// ส่งโน้ตเข้าคลังจากหน้าอื่น: ฟอร์มเพิ่มประโยคอยู่ในหน้าคลัง → พาไป /?panel=compose แล้วหน้าคลังเปิดฟอร์มพร้อมข้อความโน้ต
export type LibraryPanel = "compose"
export const libraryPanelUrl = (panel: LibraryPanel) => `/?panel=${panel}`
