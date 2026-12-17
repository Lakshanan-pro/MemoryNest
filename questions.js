for (const item of document.querySelectorAll(".guide li")) {
  const text = item.textContent.trim();
  const button = document.createElement("button");
  button.className = "plain";
  button.textContent = "Copy";
  button.setAttribute(
    "aria-label",
    "Copy question " +
      (item.parentNode.start +
        Array.from(item.parentNode.children).indexOf(item)),
  );
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = "Copied!";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(item.firstChild);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      button.textContent = "Selected · use Copy";
    }
    setTimeout(() => {
      button.textContent = "Copy";
    }, 2200);
  });
  item.append(button);
}
