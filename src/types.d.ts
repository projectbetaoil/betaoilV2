// ข้อมูลเครื่องและเน็ตที่เบราว์เซอร์บางตัวให้มา (Safari และ Firefox ไม่มี) TypeScript ยังไม่รู้จัก
interface Navigator {
  readonly connection?: { readonly saveData?: boolean; readonly effectiveType?: string };
  readonly deviceMemory?: number;
}
