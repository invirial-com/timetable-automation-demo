import { DistributionInput, DistributionOutput } from './types';
import { getDistributor } from './index';

export async function distribute(input: DistributionInput): Promise<DistributionOutput> {
  const distributor = getDistributor();
  const result = await distributor.distribute(input);

  // Validate the result
  const totalDistributed = result.categories.reduce((sum, cat) => sum + cat.hours, 0);
  const delta = input.gapHours - totalDistributed;

  // If there's rounding drift, adjust the largest non-Jira category
  if (Math.abs(delta) > 0.01) {
    if (result.categories.length === 0) {
      throw new Error('LLM returned no categories to distribute');
    }

    // Find the largest category and adjust it
    let largestIndex = 0;
    let largestHours = result.categories[0].hours;

    for (let i = 1; i < result.categories.length; i++) {
      if (result.categories[i].hours > largestHours) {
        largestHours = result.categories[i].hours;
        largestIndex = i;
      }
    }

    result.categories[largestIndex].hours = parseFloat(
      (result.categories[largestIndex].hours + delta).toFixed(2)
    );
  }

  return result;
}
