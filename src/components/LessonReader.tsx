import { useEffect } from 'react';
import { BookOpen, Info, Lightbulb, TriangleAlert, X } from 'lucide-react';
import type { LessonSection } from '../types/arena';
import { FormattedText } from './FormattedText';

interface LessonReaderProps {
  lesson: LessonSection;
  courseTitle: string;
  onClose: () => void;
  onStartPractice?: () => void;
}

const CALLOUT_STYLES = {
  tip: {
    bg: 'bg-[#EAF3FF]',
    border: 'border-[#CFE1F9]',
    text: 'text-[#1D4E89]',
    icon: Lightbulb,
  },
  warning: {
    bg: 'bg-[#FEF6E8]',
    border: 'border-[#F3DFBC]',
    text: 'text-[#8B5A12]',
    icon: TriangleAlert,
  },
  example: {
    bg: 'bg-[#F6F9FD]',
    border: 'border-[#E6ECF3]',
    text: 'text-[#334B6E]',
    icon: Info,
  },
  summary: {
    bg: 'bg-[#E9F8F2]',
    border: 'border-[#C5EBDD]',
    text: 'text-[#166B4E]',
    icon: BookOpen,
  },
} as const;

export function LessonReader({ lesson, courseTitle, onClose, onStartPractice }: LessonReaderProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#172B4D]/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lesson-reader-title"
      onClick={onClose}
    >
      <div
        className="animate-gentle flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E6ECF3] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E6ECF3] px-6 py-5">
          <div className="min-w-0">
            <p className="text-xs text-[#718096]">
              {courseTitle}
              {lesson.subtitle ? ` · ${lesson.subtitle}` : ''}
            </p>
            <h2 id="lesson-reader-title" className="mt-1 text-xl font-bold text-[#172B4D]">
              {lesson.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن درس‌نامه"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#718096] transition-colors hover:bg-[#EAF3FF] hover:text-[#172B4D] focus-visible:outline-2 focus-visible:outline-[#2878C8]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="subtle-scroll flex-1 space-y-5 overflow-y-auto px-6 py-6 text-[15px] leading-8 text-[#334B6E]">
          {lesson.description && <p className="text-[#4A5B75]">{lesson.description}</p>}

          {lesson.blocks.map((block, idx) => {
            switch (block.type) {
              case 'heading':
                return (
                  <h3 key={idx} className="pt-2 text-lg font-bold text-[#172B4D]">
                    {block.text}
                  </h3>
                );
              case 'subheading':
                return (
                  <h4 key={idx} className="pt-1 text-base font-semibold text-[#172B4D]">
                    {block.text}
                  </h4>
                );
              case 'paragraph':
                return (
                  <p key={idx} className="leading-8">
                    <FormattedText text={block.text ?? ''} />
                  </p>
                );
              case 'list':
                if (block.ordered) {
                  return (
                    <ol key={idx} className="list-decimal space-y-2 pr-6 text-[#334B6E]">
                      {(block.items ?? []).map((item, i) => (
                        <li key={i}>
                          <FormattedText text={item} />
                        </li>
                      ))}
                    </ol>
                  );
                }
                return (
                  <ul key={idx} className="list-disc space-y-2 pr-6 text-[#334B6E]">
                    {(block.items ?? []).map((item, i) => (
                      <li key={i}>
                        <FormattedText text={item} />
                      </li>
                    ))}
                  </ul>
                );
              case 'table':
                return (
                  <div key={idx} className="subtle-scroll overflow-x-auto rounded-xl border border-[#E6ECF3]">
                    <table className="w-full border-collapse text-right text-sm">
                      <tbody>
                        {(block.rows ?? []).map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            className={
                              rIdx === 0
                                ? 'bg-[#F6F9FD] font-semibold text-[#172B4D]'
                                : 'border-t border-[#E6ECF3] text-[#334B6E]'
                            }
                          >
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="px-4 py-2.5 align-top">
                                <FormattedText text={cell} />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              case 'code':
                return (
                  <pre
                    key={idx}
                    dir="ltr"
                    className="font-code subtle-scroll overflow-x-auto rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] p-4 text-left text-[13px] leading-6 text-[#172B4D]"
                  >
                    <code>{block.text}</code>
                  </pre>
                );
              case 'math':
                return (
                  <div
                    key={idx}
                    dir="ltr"
                    className="font-code rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-4 py-3 text-center text-sm text-[#172B4D]"
                  >
                    {block.text}
                  </div>
                );
              case 'quote':
                return (
                  <blockquote
                    key={idx}
                    className="rounded-xl border border-[#E6ECF3] bg-[#F6F9FD] px-5 py-4 text-[#4A5B75]"
                  >
                    <FormattedText text={block.text ?? ''} />
                  </blockquote>
                );
              case 'callout': {
                const style = CALLOUT_STYLES[block.tone ?? 'tip'];
                const Icon = style.icon;
                return (
                  <div
                    key={idx}
                    className={`rounded-xl border ${style.border} ${style.bg} p-4 ${style.text}`}
                  >
                    <div className="mb-1.5 flex items-center gap-2 text-sm font-semibold">
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{block.title ?? 'نکته'}</span>
                    </div>
                    <p className="text-sm leading-7">
                      <FormattedText text={block.text ?? ''} />
                    </p>
                  </div>
                );
              }
              default:
                return null;
            }
          })}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[#E6ECF3] bg-[#F6F9FD] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="whitespace-nowrap shrink-0 rounded-xl border border-[#CBD8E6] bg-white px-4 py-2 text-sm font-medium text-[#172B4D] transition-colors hover:bg-[#EAF3FF]"
          >
            بستن
          </button>
          {onStartPractice && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartPractice();
              }}
              className="whitespace-nowrap shrink-0 rounded-xl bg-[#2878C8] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1E63A8]"
            >
              شروع تمرین این بخش
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
