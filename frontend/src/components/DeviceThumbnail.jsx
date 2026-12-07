import phone from "../assets/device-phone.jpg";
import laptop from "../assets/device-laptop.jpg";
import tablet from "../assets/device-tablet.jpg";
import parts from "../assets/electronics-parts.jpg";
import repairBench from "../assets/repair-bench.jpg";

export const devicePhotos = {
  phone,
  laptop,
  tablet,
  parts,
  repairBench,
  watch: "/images/devices/smartwatch.jpg",
};

const hardware = "/images/devices/";
const componentTypes = [
  [/battery/i,"Batteries","battery"], [/display|screen|oled|lcd/i,"Displays","display"],
  [/port|connector|charging|usb/i,"Connectors","port"], [/cpu|processor/i,"Processors","processor"],
  [/board|logic/i,"Boards","motherboard"], [/tool|solder/i,"Tools","tools"],
  [/keyboard|keycap/i,"Keyboards","keyboard"],
];
export function partCategory(name) {
  return componentTypes.find(([match]) => match.test(name))?.[1] || "Other parts";
}
export function getPhoto(name, kind) {
  if (kind === "parts") {
    const id = componentTypes.find(([match]) => match.test(name))?.[2];
    return id && id !== "keyboard" ? hardware + id + ".webp" : id === "keyboard" ? laptop : parts;
  }
  const deviceName = String(name || "").toLowerCase();
  const brands = [[/galaxy watch/,"galaxy-watch"],[/ipad/,"ipad"],[/galaxy tab|tablet/,null],
    [/macbook/,"macbook"],[/inspiron|latitude|dell/,"dell"],[/pavilion|elitebook|\bhp\b/,"hp"],
    [/redmi|xiaomi/,"redmi"],[/oneplus|nord/,"oneplus"],[/vivo/,"vivo"],[/oppo/,"oppo"],[/galaxy/,"galaxy"]];
  for (const [match, id] of brands) if (match.test(deviceName)) return id ? hardware + id + ".webp" : tablet;
  if (/ideapad|thinkpad|asus|vivobook|zenbook|lenovo.*laptop/.test(deviceName)) return laptop;
  if (deviceName.includes("watch")) return devicePhotos.watch;
  if (deviceName.includes("laptop") || deviceName.includes("notebook")) {
    return laptop;
  }
  if (deviceName.includes("tablet") || deviceName.includes("ipad")) {
    return tablet;
  }
  return phone;
}

export default function DeviceThumbnail({ name, kind = "device", compact = false }) {
  return (
    <span
      className={`device-thumbnail${compact ? " device-thumbnail-compact" : ""}`}
      aria-hidden="true"
      title="Illustrative device or component photograph"
    >
      <img alt="" loading="lazy" src={getPhoto(name, kind)} />
    </span>
  );
}
