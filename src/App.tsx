import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Home } from './ui/home/Home';
import { GenesisStudio } from './ui/genesis/GenesisStudio';
import { WorldHub } from './ui/world/WorldHub';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/genesis" element={<GenesisStudio />} />
        <Route path="/world/:worldId" element={<WorldHub />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
