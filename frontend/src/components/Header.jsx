export const REPO_URL = 'https://github.com/nitishchunduru/AI-Powered-Chatbot-for-Supplier-and-Product-Information';

export default function Header() {
  return (
    <header className="nav">
      <a className="brand" href="#top" aria-label="Supplier and Product Chatbot, back to top">
        <span className="brand-mark" aria-hidden="true" />
        Supplier Chatbot
      </a>
      <nav aria-label="Main">
        <a href="#features">Features</a>
        <a href="#chat">Try it</a>
        <a href={REPO_URL} target="_blank" rel="noreferrer">
          GitHub
        </a>
      </nav>
    </header>
  );
}
