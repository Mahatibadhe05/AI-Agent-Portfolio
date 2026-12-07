import React from 'react';
import { Star } from 'lucide-react';

interface StarRatingProps {
  rating: number;
  showText?: boolean;
}

export const StarRating: React.FC<StarRatingProps> = ({ rating, showText = true }) => {
  return (
    <div className="inline-flex items-center gap-1.5" aria-label={`${rating} out of 5 stars`}>
      <div className="inline-flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={`w-4 h-4 ${
              star <= Math.round(rating)
                ? 'fill-[#237A43] text-[#237A43]'
                : 'fill-[#E5EDE8] text-[#D2E0D7]'
            }`}
          />
        ))}
      </div>
      {showText && (
        <span className="text-xs font-semibold text-[#42574D] tabular-nums">({rating}/5)</span>
      )}
    </div>
  );
};
