// VillageRow fields are name, mandal index, LGD code, category and optional PIN.
window.VF_CSV = function (state, district, mandal, rows, localNames, translitNames) {
  function field(value) {
    var text = String(value ?? "");
    if (/^[=+@\t\r-]/.test(text)) text = "'" + text;
    return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }
  var lines = ["State,District,Mandal,Village,Native name,Village code,Pincode"];
  rows.forEach(function (row) {
    var native = localNames[row[2]] || translitNames[row[2]] || "";
    lines.push([state, district, mandal, row[0], native, row[2], row[4]].map(field).join(","));
  });
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
};
