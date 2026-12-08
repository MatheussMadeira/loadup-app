import { strings } from "@/constants/strings";
import { DayOfWeek, SeriesType } from "@/types";

export const DAY_LABEL: Record<DayOfWeek, string> = {
  monday: strings.trainingPlan.monday,
  tuesday: strings.trainingPlan.tuesday,
  wednesday: strings.trainingPlan.wednesday,
  thursday: strings.trainingPlan.thursday,
  friday: strings.trainingPlan.friday,
  saturday: strings.trainingPlan.saturday,
  sunday: strings.trainingPlan.sunday,
};

export { SERIES_LABEL } from "@/lib/seriesTypes";
export { SERIES_COLOR } from "../../train/utils";

export const VALID_DAYS: DayOfWeek[] = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

export function isValidDay(day: string): day is DayOfWeek {
  return VALID_DAYS.includes(day as DayOfWeek);
}
