import React, { useState, useEffect } from 'react';
import { Button, Spinner, XIcon, StarIcon } from './ui';
import { submitFeedback } from '../api';

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({ isOpen, onClose }) => {
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    // Reset state when modal is re-opened
    if (isOpen) {
        setRating(0);
        setHoverRating(0);
        setComment('');
        setSubmitted(false);
        setIsSubmitting(false);
    }
  }, [isOpen])

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating === 0) {
      alert("Please provide a rating by clicking on a star.");
      return;
    }
    setIsSubmitting(true);
    
    try {
        await submitFeedback(rating, comment);
        setSubmitted(true);
    } catch (error) {
        console.error("Failed to save feedback:", error);
        alert("Sorry, we couldn't save your feedback. Please try again.");
    } finally {
        setIsSubmitting(false);
    }
  };
  
  return (
    <div
      className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 transition-opacity duration-300 z-[6000]"
      style={{ animation: 'fadeIn 0.2s ease-out' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
    >
      <div
        className="bg-card rounded-lg shadow-2xl w-full max-w-md overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        style={{ animation: 'scaleUp 0.2s ease-out' }}
      >
        <div className="p-4 border-b border-border flex items-center justify-between">
          <h2 id="feedback-modal-title" className="text-xl font-bold text-primary">
            {submitted ? 'Thank You!' : 'Share Your Feedback'}
          </h2>
          <button onClick={onClose} className="p-1 rounded-full hover:bg-accent text-muted-foreground hover:text-foreground" aria-label="Close">
            <XIcon className="w-6 h-6" />
          </button>
        </div>
        
        {submitted ? (
             <div className="p-8 text-center">
                <p className="text-lg text-muted-foreground">Your feedback has been submitted successfully. We appreciate you helping us improve!</p>
                <Button onClick={onClose} className="mt-6">Close</Button>
            </div>
        ) : (
            <form onSubmit={handleSubmit}>
                <div className="p-6 space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-muted-foreground mb-2">How would you rate your experience?</label>
                        <div className="flex justify-center items-center space-x-2" onMouseLeave={() => setHoverRating(0)}>
                        {[1, 2, 3, 4, 5].map((star) => (
                            <button
                                type="button"
                                key={star}
                                onClick={() => setRating(star)}
                                onMouseEnter={() => setHoverRating(star)}
                                className="text-yellow-400 focus:outline-none transition-transform transform hover:scale-125"
                                aria-label={`Rate ${star} out of 5 stars`}
                            >
                                <StarIcon 
                                    className="w-8 h-8" 
                                    fill={(hoverRating || rating) >= star ? 'currentColor' : 'none'} 
                                />
                            </button>
                        ))}
                        </div>
                    </div>
                    <div>
                        <label htmlFor="comment" className="block text-sm font-medium text-muted-foreground">Any comments or suggestions? (Optional)</label>
                        <textarea
                        id="comment"
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        rows={4}
                        className="mt-1 block w-full bg-input border border-border rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm"
                        placeholder="Tell us what you think..."
                        />
                    </div>
                </div>
                <div className="px-6 py-4 bg-secondary/50 border-t border-border flex justify-end gap-3">
                    <Button type="button" onClick={onClose} className="bg-secondary text-secondary-foreground hover:bg-secondary/80">
                        Cancel
                    </Button>
                    <Button type="submit" disabled={rating === 0 || isSubmitting}>
                        {isSubmitting && <Spinner className="mr-2 h-4 w-4" />}
                        Submit Feedback
                    </Button>
                </div>
            </form>
        )}
      </div>
    </div>
  );
};