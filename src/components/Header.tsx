import { Leaf } from 'lucide-react';

interface HeaderProps {
  activeSection: 'leaf-check' | 'care-steps' | 'ask-gemini';
  onNavigate: (section: 'leaf-check' | 'care-steps' | 'ask-gemini') => void;
  onNewCheck: () => void;
}

export function Header({ activeSection, onNavigate, onNewCheck }: HeaderProps) {
  const navItems: Array<{ id: 'leaf-check' | 'care-steps' | 'ask-gemini'; label: string }> = [
    { id: 'leaf-check', label: 'Leaf Check' },
    { id: 'care-steps', label: 'Care Steps' },
    { id: 'ask-gemini', label: 'Ask Gemini' },
  ];

  return (
    <header className="w-full border-b border-[#e5e8df] bg-[#f6f7f1]/95 backdrop-blur-sm sticky top-0 z-30">
      <div className="max-w-[1040px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        <a
          href="#leaf-check"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('leaf-check');
          }}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2c5534] rounded-lg"
        >
          <span className="w-8 h-8 rounded-lg bg-[#2c5534] flex items-center justify-center text-white shrink-0">
            <Leaf className="w-4 h-4" strokeWidth={2.2} />
          </span>
          <span className="font-display font-bold text-[19px] tracking-tight text-[#1a221b]">
            leafwell
          </span>
        </a>

        <nav aria-label="Primary" className="hidden sm:flex items-center gap-7">
          {navItems.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(item.id);
                }}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                  isActive
                    ? 'text-[#1a221b] border-[#2c5534]'
                    : 'text-[#5b665c] border-transparent hover:text-[#1a221b]'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onNewCheck}
            className="px-4 py-2 text-sm font-medium text-[#1a221b] bg-white border border-[#dce0d5] rounded-lg hover:bg-[#f0f2ea] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2c5534]"
          >
            New Check
          </button>
        </div>
      </div>
    </header>
  );
}
