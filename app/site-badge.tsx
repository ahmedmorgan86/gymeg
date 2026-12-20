// The listing link to Machroui. It used to render the listing's badge image straight from
// machroui.com, but that endpoint answers 503 with a JSON maintenance page, and Chrome blocks a
// JSON body where an image was expected (ERR_BLOCKED_BY_ORB). That one failed request failed the crawl gate on
// /demo and /privacy at both widths (20 December). A local copy of the badge would be a still
// picture of a service that is down and changing, so the footer links the listing by name
// instead: no third-party request, nothing to go stale, and the way to the listing stays.
export default function SiteBadge() {
  return (
    <a className="site-badge" href="https://machroui.com/s/gymeg?utm_source=badge" target="_blank" rel="noopener">
      Featured on Machroui
    </a>
  );
}
