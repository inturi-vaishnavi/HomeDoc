import { database } from "../../database/connection";
import type { DocumentMimeType } from "./document-file-validation";
import type { DocumentMetadata } from "./document.schemas";

export interface NewDocumentRecord {
  id: string;
  userId: string;
  originalFilename: string;
  storageFilename: string;
  documentType: DocumentMetadata["category"];
  mimeType: DocumentMimeType;
  fileSize: number;
  fileHash: string;
  title: string;
  documentDate: string | null;
}

export interface DocumentDto {
  id: string;
  title: string;
  category: DocumentMetadata["category"];
  documentDate: string | null;
  originalFilename: string;
  mimeType: DocumentMimeType;
  fileSize: number;
  processingStatus: "uploaded" | "processing" | "extracted" | "failed";
  uploadedAt: string;
}

interface DocumentRow {
  id: string;
  title: string;
  document_type: DocumentMetadata["category"];
  document_date: string | null;
  original_filename: string;
  mime_type: DocumentMimeType;
  file_size: number;
  processing_status: DocumentDto["processingStatus"];
  uploaded_at: string;
}

const insertDocumentStatement = database.prepare<
  [
    string,
    string,
    string,
    string,
    DocumentMetadata["category"],
    DocumentMimeType,
    number,
    string,
    string,
    string | null,
  ]
>(
  `INSERT INTO medical_documents (
     id, user_id, original_filename, storage_filename, document_type,
     mime_type, file_size, file_hash, title, document_date
   )
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
);
const findInsertedDocumentStatement = database.prepare<
  [string, string],
  DocumentRow
>(
  `SELECT id, title, document_type, document_date, original_filename,
          mime_type, file_size, processing_status, uploaded_at
   FROM medical_documents
   WHERE id = ? AND user_id = ?`,
);

function toDocumentDto(row: DocumentRow): DocumentDto {
  return {
    id: row.id,
    title: row.title,
    category: row.document_type,
    documentDate: row.document_date,
    originalFilename: row.original_filename,
    mimeType: row.mime_type,
    fileSize: row.file_size,
    processingStatus: row.processing_status,
    uploadedAt: row.uploaded_at,
  };
}

const insertDocumentTransaction = database.transaction(
  (record: NewDocumentRecord): DocumentDto => {
    insertDocumentStatement.run(
      record.id,
      record.userId,
      record.originalFilename,
      record.storageFilename,
      record.documentType,
      record.mimeType,
      record.fileSize,
      record.fileHash,
      record.title,
      record.documentDate,
    );

    const row = findInsertedDocumentStatement.get(record.id, record.userId);
    if (!row) {
      throw new Error("Inserted document record could not be retrieved.");
    }

    return toDocumentDto(row);
  },
);

export function createDocumentRecord(record: NewDocumentRecord): DocumentDto {
  return insertDocumentTransaction(record);
}
