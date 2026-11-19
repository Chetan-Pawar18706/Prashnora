export function gradeLabel(percentage: number): string {
  if (percentage >= 90) return 'A+';
  if (percentage >= 80) return 'A';
  if (percentage >= 70) return 'B+';
  if (percentage >= 60) return 'B';
  if (percentage >= 50) return 'C';
  if (percentage >= 40) return 'D';
  return 'E';
}

export function gradeRemark(percentage: number): string {
  if (percentage >= 90) return 'Outstanding! You have mastered this quiz.';
  if (percentage >= 80) return 'Excellent work — keep it up!';
  if (percentage >= 70) return 'Very good performance.';
  if (percentage >= 60) return 'Good job — a little more practice will help.';
  if (percentage >= 50) return 'Average performance — review the explanations below.';
  if (percentage >= 40) return 'You are getting there — revise the weak topics.';
  return 'Keep practicing — the answer review below will help you improve.';
}

export function gradeClass(percentage: number): string {
  if (percentage >= 80) return 'grade-excellent';
  if (percentage >= 60) return 'grade-good';
  if (percentage >= 40) return 'grade-average';
  return 'grade-low';
}

export function distributionShare(count: number, total: number): number {
  return total === 0 ? 0 : Number(((count / total) * 100).toFixed(2));
}

export function formatDuration(totalSeconds: number): string {
  const safeSeconds = Math.max(totalSeconds, 0);
  const hours = Math.floor(safeSeconds / 3600)
    .toString()
    .padStart(2, '0');
  const minutes = Math.floor((safeSeconds % 3600) / 60)
    .toString()
    .padStart(2, '0');
  const seconds = (safeSeconds % 60).toString().padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}
