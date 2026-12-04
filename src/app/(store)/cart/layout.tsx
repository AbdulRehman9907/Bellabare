// The bag page runs in the browser, so its tab title is set here
export const metadata = { title: "Your bag", robots: { index: false } };

export default function CartLayout({ children }: { children: React.ReactNode }) {
  return children;
}
