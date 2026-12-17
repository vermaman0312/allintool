import type { Metadata } from "next";
import { ExamStudyTool } from "@/tools/management/exam-study-tool";

export const metadata: Metadata = {
  title: "Exam & Study Manager",
  description: "Subject/chapter syllabus completion tracker, daily study timetable, spaced revision log and mock test score progress chart.",
};

export default function Page() {
  return <ExamStudyTool />;
}
