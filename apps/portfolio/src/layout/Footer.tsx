import { FloatingDockFooter } from "./FloatingDockFooter";

export function Footer() {
  return (
    <footer className="site-footer">
      <a href="#top">Return to top ↑</a>
      <p className="footer-domain">th-m.dev</p>
      <FloatingDockFooter />
    </footer>
  );
}
