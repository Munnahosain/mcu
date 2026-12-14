import Image from "next/image";

/** Full-area loading screen: the MCU logo, large and centered, revealing in a loop. */
export default function BrandLoader() {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col items-center justify-center">
      <div className="mcu-loader-logo relative h-36 w-36 sm:h-44 sm:w-44">
        <Image src="/MCU-LOGO-0.2V-1.png" alt="" width={352} height={352} priority className="absolute inset-0 h-full w-full object-contain opacity-15" />
        <Image src="/MCU-LOGO-0.2V-1.png" alt="" width={352} height={352} priority className="mcu-loader-reveal absolute inset-0 h-full w-full object-contain" />
      </div>
    </div>
  );
}
