import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { FaGripHorizontal } from 'react-icons/fa';

interface SortablePanelProps {
    id: string;
    title: string;
    children: React.ReactNode;
    isFlexible?: boolean;
}

export const SortablePanel = ({
    id,
    title,
    children,
    isFlexible = false,
}: SortablePanelProps) => {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id });

    const style: React.CSSProperties = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
        scale: isDragging ? 0.98 : 1,
        zIndex: isDragging ? 20 : 1,
    };

    return (
        <section
            ref={setNodeRef}
            style={style}
            className={`bg-neutral-900/90 border border-neutral-800/90 rounded-xl overflow-hidden flex flex-col shadow-[0_6px_24px_rgba(0,0,0,0.35)] ${
                isFlexible ? 'flex-1 min-h-0' : 'shrink-0'
            }`}
        >
            <header
                {...attributes}
                {...listeners}
                className="bg-gradient-to-r from-neutral-800/80 via-neutral-800/50 to-neutral-900/70 px-3 py-2 cursor-grab active:cursor-grabbing border-b border-neutral-800/90 flex items-center justify-between flex-shrink-0 group"
            >
                <div className="flex items-center gap-2 min-w-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-400/80 shadow-[0_0_6px_rgba(56,189,248,0.65)] flex-shrink-0" />
                    <span className="text-[11px] font-bold text-neutral-300 uppercase tracking-widest truncate">
                        {title}
                    </span>
                </div>
                <span className="text-neutral-600 group-hover:text-neutral-300 transition-colors p-0.5 rounded">
                    <FaGripHorizontal size={11} />
                </span>
            </header>

            <div
                className={`p-2.5 ${
                    isFlexible ? 'flex-1 min-h-0 flex flex-col overflow-hidden' : ''
                }`}
            >
                {children}
            </div>
        </section>
    );
};
