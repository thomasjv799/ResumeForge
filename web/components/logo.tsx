import Image from "next/image";
import icon from "@/app/icon.svg";

export function Logo() {
  return (
    <span className="flex items-center gap-2.5 text-[15px] font-semibold tracking-tight">
      <Image src={icon} alt="" width={30} height={30} unoptimized />
      Resume Forge
    </span>
  );
}
