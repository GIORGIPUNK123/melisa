import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FaceSlightlySmilingPlus } from 'lucide-react';
import { MessageReactionT, ReactionTypeT } from '@/types';

export interface GroupedReaction {
  reactionId: string;
  userReactionId?: string;
  emoji: string;
  name: string;
  count: number;
  hasReacted: boolean;
  userIds: string[];
}

export const ReactionPicker = (props: {
  catalog: ReactionTypeT[];
  selectedReactionId?: string;
  onSelect: (reactionId: string) => void;
}) => {
  const { catalog, selectedReactionId, onSelect } = props;
  const [isOpen, setIsOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!isOpen) return;

    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger || !menu) return;

    const gap = 8;
    const viewportPadding = 8;
    const triggerRect = trigger.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const spaceAbove = triggerRect.top;
    const spaceBelow = window.innerHeight - triggerRect.bottom;
    const openUp =
      spaceAbove >= menuRect.height + gap || spaceAbove >= spaceBelow;

    const rawTop = openUp
      ? triggerRect.top - menuRect.height - gap
      : triggerRect.bottom + gap;
    const maxTop = window.innerHeight - menuRect.height - viewportPadding;
    const top = Math.min(
      Math.max(rawTop, viewportPadding),
      Math.max(viewportPadding, maxTop),
    );

    // Keep the whole picker inside the viewport. A centred picker next to a
    // wide image can otherwise push the first emoji off the left edge.
    const centeredLeft =
      triggerRect.left + triggerRect.width / 2 - menuRect.width / 2;
    const maxLeft = Math.max(
      viewportPadding,
      window.innerWidth - menuRect.width - viewportPadding,
    );
    const left = Math.min(Math.max(centeredLeft, viewportPadding), maxLeft);

    setMenuPosition({ top, left });
  }, [isOpen, catalog.length]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        pickerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    const handleScroll = (event: Event) => {
      if (menuRef.current?.contains(event.target as Node)) return;
      setIsOpen(false);
    };

    const handleResize = () => setIsOpen(false);

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [isOpen]);

  const handleToggle = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    setMenuPosition(null);
    setIsOpen(true);
  };

  const handleSelect = (reactionId: string) => {
    onSelect(reactionId);
    setIsOpen(false);
  };

  const menu = isOpen ? (
    <div
      ref={menuRef}
      role='menu'
      aria-label='Choose a reaction'
      className='fixed z-[60] flex max-w-[calc(100vw-1rem)] items-center gap-1 overflow-x-auto rounded-xl border border-border-strong bg-panel/95 p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.45)] backdrop-blur'
      style={{
        top: menuPosition?.top ?? 0,
        left: menuPosition?.left ?? 0,
        visibility: menuPosition ? 'visible' : 'hidden',
      }}
    >
      {catalog.map((reaction) => (
        <button
          key={reaction.uid}
          type='button'
          role='menuitem'
          title={reaction.name}
          aria-label={`React with ${reaction.name}`}
          aria-pressed={selectedReactionId === reaction.uid}
          onClick={() => handleSelect(reaction.uid)}
          className={`flex items-center justify-center rounded-full p-1.5 text-base transition-all duration-150 cursor-pointer hover:scale-110 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
            selectedReactionId === reaction.uid
              ? 'scale-110 bg-primary-soft ring-1 ring-primary/40'
              : ''
          }`}
        >
          {reaction.reaction}
        </button>
      ))}
    </div>
  ) : null;

  return (
    <div
      className='inline-flex relative justify-center items-center'
      ref={pickerRef}
    >
      <button
        ref={triggerRef}
        type='button'
        aria-label='Add reaction'
        aria-haspopup='menu'
        aria-expanded={isOpen}
        onClick={handleToggle}
        className={`flex items-center justify-center rounded-lg p-2 transition-colors cursor-pointer hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
          selectedReactionId
            ? 'text-primary'
            : 'text-muted hover:text-foreground'
        }`}
      >
        <FaceSlightlySmilingPlus size={20} />
      </button>

      {menu && createPortal(menu, document.body)}
    </div>
  );
};

export const ReactionBadges = (props: {
  reactions: GroupedReaction[];
  onToggle: (reactionId: string) => void;
}) => {
  const { reactions, onToggle } = props;

  if (reactions.length === 0) return null;

  return (
    <div className='flex flex-wrap gap-1 px-1 text-xs select-none'>
      {reactions.map((reaction) => (
        <button
          key={reaction.reactionId}
          type='button'
          onClick={() => onToggle(reaction.reactionId)}
          title={reaction.name}
          aria-pressed={reaction.hasReacted}
          className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
            reaction.hasReacted
              ? 'border-primary/40 bg-primary-soft text-primary'
              : 'border-border-strong bg-surface/80 text-muted hover:bg-surface-hover hover:text-foreground'
          }`}
        >
          <span>{reaction.emoji}</span>
          {reaction.count > 1 && (
            <span className='text-[11px] font-semibold text-foreground'>
              {reaction.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
};

export const groupReactions = (
  reactions: MessageReactionT[],
  catalog: ReactionTypeT[],
  currentUserId?: string,
): GroupedReaction[] => {
  const grouped = new Map<string, GroupedReaction>();

  for (const reaction of reactions) {
    const catalogItem = catalog.find(
      (item) => item.uid === reaction.reaction_id,
    );
    const emoji = catalogItem?.reaction || reaction.reaction?.reaction || '👍';
    const name = catalogItem?.name || reaction.reaction?.name || '';
    const isMine = reaction.user_id === currentUserId;
    const existing = grouped.get(reaction.reaction_id);

    if (existing) {
      existing.count += 1;
      existing.userIds.push(reaction.user_id);
      if (isMine) {
        existing.hasReacted = true;
        existing.userReactionId = reaction.id;
      }
      continue;
    }

    grouped.set(reaction.reaction_id, {
      reactionId: reaction.reaction_id,
      userReactionId: isMine ? reaction.id : undefined,
      emoji,
      name,
      count: 1,
      hasReacted: isMine,
      userIds: [reaction.user_id],
    });
  }

  return Array.from(grouped.values());
};
