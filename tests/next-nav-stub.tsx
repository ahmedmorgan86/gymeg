// Test-only stub: the harness renders real app components outside a Next app, where
// next/navigation has no router to hand out and throws "invariant expected app router to be
// mounted". Only the surface the components actually call is provided.
export function useRouter() {
  return {
    push() {},
    replace() {},
    refresh() {},
    back() {},
    forward() {},
    prefetch() {},
  };
}
export function useSearchParams() {
  return new URLSearchParams();
}
export function usePathname() {
  return '/';
}
export function useParams() {
  return {};
}
export function redirect() {}
export function notFound() {}
export function permanentRedirect() {}
