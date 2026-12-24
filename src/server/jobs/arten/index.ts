import { registriereJobArt } from "../registry";
import { JOB_WARTUNG, wartung } from "./wartung";

/** Meldet alle Job-Arten an; ruft der Worker beim Start auf. */
export function registriereAlleJobArten(): void {
  registriereJobArt(JOB_WARTUNG, wartung);
}
