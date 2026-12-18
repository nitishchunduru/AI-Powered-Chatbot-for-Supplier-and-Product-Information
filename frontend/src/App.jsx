import Header from './components/Header';
import Chatbox from './components/Chatbox';

export default function App() {
  return (
    <div className="app">
      <Header />
      <main>
        <Chatbox />
      </main>
    </div>
  );
}
