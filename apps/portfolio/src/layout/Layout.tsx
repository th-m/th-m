import { Body } from "./Body";
import { Footer } from "./Footer";
import { Header } from "./Header";

export function Layout({ children, preview = false }: { children: React.ReactNode; preview?: boolean }) {
  return (
    <div className={preview ? "site-preview" : "site-layout"} id="top">
      {!preview && <a className="skip-link" href="#main">Skip to content</a>}
      {!preview && <Header />}
      <Body>{children}</Body>
      {!preview && <Footer />}
    </div>
  );
}
