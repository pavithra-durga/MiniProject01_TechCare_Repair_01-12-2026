export default function ContextStrip({ image, alt, title, description }) {
  return <div className="context-strip">
    <img src={`/images/devices/${image}`} alt={alt} loading="lazy" />
    <div><h2>{title}</h2><p>{description}</p></div>
  </div>;
}
