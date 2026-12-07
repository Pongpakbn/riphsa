// หน้า "/" มีสองมุมมอง: ฝึก (ค่าเริ่มต้น) กับคลัง — เก็บใน ?view= ไม่แยก route
// (คลังยังฝังใน RSC ของ "/" ตามเดิม โหมดออฟไลน์และ revalidatePath('/') จึงไม่ต้องแก้)
export type HomeView = 'practice' | 'library'

// ?panel= คือคำสั่งเปิดฟอร์มของหน้าคลัง → ต้องอยู่มุมมองคลัง
export function homeViewFrom(view: string | null, panel: string | null = null): HomeView {
  return view === 'library' || !!panel ? 'library' : 'practice'
}

export function homeUrl(view: HomeView): string {
  return view === 'library' ? '/?view=library' : '/'
}
