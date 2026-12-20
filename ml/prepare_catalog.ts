// Đọc metadata JSON được phép sử dụng từ tệp cục bộ.
import {
  fitCatalog,
  type Metadata,
} from "../supabase/functions/_shared/recommendation_model.ts";
const [input, output] = Deno.args;
if (!input || !output) {
  throw Error("Cần đường dẫn danh mục JSON và tệp kết quả");
}
const rows: Metadata[] = JSON.parse(await Deno.readTextFile(input));
const artifact = await fitCatalog(rows);
await Deno.writeTextFile(output, JSON.stringify(artifact) + "\n");
console.log(artifact.model_version);
