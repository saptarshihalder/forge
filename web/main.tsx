import '@fontsource-variable/anek-latin/wdth.css';
import { render } from 'preact';
import { Chain } from './sections/Chain.tsx';
import { Gap } from './sections/Gap.tsx';
import { Hero } from './sections/Hero.tsx';
import { Ideas } from './sections/Ideas.tsx';
import { India } from './sections/India.tsx';
import { Days, Foot, Limits } from './sections/Start.tsx';
import { Workbench } from './sections/Workbench.tsx';
import { Years } from './sections/Years.tsx';
import './style.css';

function App() {
  return (
    <>
    <main>
      <Hero />
      <Gap />
      <Chain />
      <Workbench />
      <Ideas />
      <India />
      <Years />
      <Days />
      <Limits />
    </main>
    <Foot />
    </>
  );
}

render(<App />, document.getElementById('app')!);
