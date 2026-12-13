// The listing badge from Machroui. It has to be plain markup in the server HTML, not something
// a script injects after load, so every public footer renders it directly. The 240x56 box is
// fixed and the image loads lazily, so the footer never shifts while it arrives.
export default function SiteBadge() {
  return (
    <a className="site-badge" href="https://machroui.com/s/gymeg?utm_source=badge" target="_blank" rel="noopener">
      <img src="https://machroui.com/api/badge?slug=gymeg" alt="Featured on Machroui" width={240} height={56} loading="lazy" decoding="async" />
    </a>
  );
}
