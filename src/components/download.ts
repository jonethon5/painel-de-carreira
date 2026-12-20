/** Salva um arquivo no aparelho, sem passar por nenhum servidor. */
export function downloadFile(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  // Dá tempo do navegador começar o download antes de liberar a memória.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
