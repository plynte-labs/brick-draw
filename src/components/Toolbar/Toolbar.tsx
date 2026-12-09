import React from 'react';
import { PropertySliders } from './PropertySliders';
import { ExportButton } from './ExportButton';
import { ImportImageButton } from './ImportImageButton';

const Toolbar: React.FC = () => {
  return (
    <aside className="z-20 flex h-full w-72 shrink-0 select-none flex-col border-r border-neutral-800/90 bg-neutral-900/95 shadow-2xl backdrop-blur-md">
      {/* Scrollable Brush Properties */}
      <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <PropertySliders />
      </div>

      {/* Docked Import / Export Footer */}
      <footer className="shrink-0 border-t border-neutral-800/90 bg-neutral-950/40 px-4 pb-4 pt-2">
        <div className="flex flex-col gap-2">
          <ImportImageButton />
          <ExportButton />
        </div>
      </footer>
    </aside>
  );
};

export default Toolbar;
