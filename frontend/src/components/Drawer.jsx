import { useEffect, useRef } from "react";

export default function Drawer({ title, children, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog className="work-drawer" ref={ref} onCancel={onClose} aria-label={title}>
    <header><h2>{title}</h2><button type="button" className="button button-secondary" onClick={onClose}>Close</button></header>
    {children}
  </dialog>;
}
