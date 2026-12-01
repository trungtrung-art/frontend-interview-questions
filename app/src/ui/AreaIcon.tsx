import { iconCuaMang } from './mang-giao-dien';

/** Icon của mảng, chỉ để trang trí: tên mảng luôn nằm ở chữ bên cạnh. */
export function AreaIcon({ mang, className }: { mang: string; className?: string }) {
  const Icon = iconCuaMang(mang);
  return <Icon aria-hidden="true" focusable="false" className={className} />;
}
