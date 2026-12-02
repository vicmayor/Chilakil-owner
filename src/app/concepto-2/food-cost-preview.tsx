import { readFile } from "node:fs/promises";
import { join } from "node:path";
import Link from "next/link";
import styles from "./view.module.css";

export async function FoodCostPreview({ language }: { language: "es" | "en" }) {
  const es = language === "es";
  const title = es ? "Food Cost · Demo" : "Food Cost · Sample data";
  const html = await readFile(
    join(process.cwd(), "src/app/concepto-2/food-cost-demo.html"),
    "utf8",
  );

  return (
    <main className={styles.foodCostPreview} lang={language}>
      <header className={styles.preview}>
        <strong>{title}</strong>
        <Link href="/concepto-2" prefetch={false}>
          {es ? "Volver a Concepto 2" : "Back to Concept 2"}
        </Link>
      </header>
      <iframe
        className={styles.foodCostFrame}
        title={title}
        sandbox="allow-scripts"
        srcDoc={html.replace("__OWNER_PREVIEW_LANGUAGE__", language)}
      />
    </main>
  );
}
