import { StreamTarget } from 'mediabunny';

const CHUNK_BYTES = 4 * 1024 * 1024;

// Keep encoded bytes in Blob storage. MP4 and WebM can both seek back to
// patch headers, so each write replaces the overlapping ranges of the file.
export function createExportTarget() {
    const parts = [];
    const stream = new WritableStream({
        write({ data, position }) {
            if (!data.byteLength) return;
            const end = position + data.byteLength;
            const part = { position, end, blob: new Blob([data]) };
            const last = parts.at(-1);
            if (!last || last.end <= position) {
                parts.push(part);
                return;
            }

            let first = 0;
            let limit = parts.length;
            while (first < limit) {
                const middle = Math.floor((first + limit) / 2);
                if (parts[middle].end <= position) first = middle + 1;
                else limit = middle;
            }
            let after = first;
            while (after < parts.length && parts[after].position < end) after++;

            const replacement = [part];
            const head = parts[first];
            const tail = parts[after - 1];
            if (head.position < position) {
                replacement.unshift({
                    position: head.position,
                    end: position,
                    blob: head.blob.slice(0, position - head.position),
                });
            }
            if (after > first && tail.end > end) {
                replacement.push({ position: end, end: tail.end, blob: tail.blob.slice(end - tail.position) });
            }
            parts.splice(first, after - first, ...replacement);
        },
    });
    const target = new StreamTarget(stream, { chunked: true, chunkSize: CHUNK_BYTES });
    return {
        target,
        toBlob(type) {
            let end = 0;
            for (const part of parts) {
                if (part.position !== end) throw new Error('The video could not be saved completely.');
                end = part.end;
            }
            return new Blob(parts.map(part => part.blob), { type });
        },
    };
}
