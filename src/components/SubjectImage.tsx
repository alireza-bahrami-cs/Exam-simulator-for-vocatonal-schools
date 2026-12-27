import { useEffect, useState } from 'react';
import type { SubjectIconName } from '../types/arena';
import { CourseIcon } from './CourseIcon';

interface SubjectImageProps {
  src: string | null | undefined;
  alt: string;
  icon: SubjectIconName;
  accentColor?: string;
  className?: string;
  aspectClass?: string;
}

export function SubjectImage({
  src,
  alt,
  icon,
  accentColor = '#2878C8',
  className = '',
  aspectClass = 'aspect-[16/10]',
}: SubjectImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`relative flex w-full items-center justify-center overflow-hidden ${aspectClass} ${className}`}
        style={{
          background: `linear-gradient(135deg, ${accentColor}1A 0%, ${accentColor}38 100%)`,
        }}
        role="img"
        aria-label={alt}
      >
        <div
          className="flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-sm"
          style={{ backgroundColor: accentColor }}
        >
          <CourseIcon name={icon} className="h-6 w-6" />
        </div>
      </div>
    );
  }

  return (
    <div className={`relative w-full overflow-hidden bg-[#EAF3FF] ${aspectClass} ${className}`}>
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
    </div>
  );
}
