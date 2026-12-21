import { AuthForm } from "../auth-form";
import type { Dot } from "@/lib/dots";
import { Thread } from "../threads";

// Invented stories, introduced as an example on the page.
const EXAMPLE: { name: string; news: string; dots: Dot[] }[] = [
  { name: "A bank share", news: "Interest rates rise", dots: [{ direction: "up", size: "large", high: true }, { direction: "down", size: "small", high: false }] },
  { name: "A cement share", news: "Diesel gets more expensive", dots: [{ direction: "down", size: "large", high: false }, { direction: "down", size: "moderate", high: false }, { direction: "up", size: "small", high: false }] },
  { name: "Bitcoin", news: "New rules are proposed", dots: [{ direction: "unclear", size: "moderate", high: false }, { direction: "up", size: "moderate", high: false }] },
];

export default function LoginPage() {
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-2">
      <header className="cloth bg-cloth px-5 pt-[max(env(safe-area-inset-top),2rem)] pb-8 text-white lg:flex lg:flex-col lg:justify-center lg:px-12">
        <div className="mx-auto w-full max-w-lg">
          <h1 className="text-4xl leading-[1.1] lg:text-5xl">See which way the news pushes what you hold</h1>
          <p className="mt-4 text-lg text-on-cloth">Each dot is a story. Left of the line pushes a price down, right pushes it up. For example:</p>
          <ul className="mt-6">
            {EXAMPLE.map((e) => (
              <li key={e.name} className="grid min-h-16 grid-cols-[minmax(0,11rem)_minmax(0,1fr)] items-center gap-2">
                <span className="leading-tight">
                  <span className="block font-semibold">{e.name}</span>
                  <span className="text-sm text-on-cloth">{e.news}</span>
                </span>
                <Thread dots={e.dots} />
              </li>
            ))}
          </ul>
        </div>
      </header>
      <main className="mx-auto w-full max-w-lg px-5 py-8 lg:flex lg:max-w-md lg:flex-col lg:justify-center">
        <h2 className="mb-5 text-2xl">Sign in</h2>
        <AuthForm />
      </main>
    </div>
  );
}
