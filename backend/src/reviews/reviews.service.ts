import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { CreateReviewDto } from './dto/reviews.dto';

interface ReviewRow {
  id: number;
  userId: number | null;
  authorName: string;
  tag: string;
  rating: number;
  comment: string;
  verifiedPurchase: number;
  createdAt: string;
}

@Injectable()
export class ReviewsService {
  constructor(private readonly dbService: DatabaseService) {}

  getAll() {
    const db = this.dbService.getConnection();
    const rows = db
      .prepare('SELECT * FROM reviews ORDER BY id DESC')
      .all() as unknown as ReviewRow[];

    const totalReviews = rows.length;
    const sumRatings = rows.reduce((acc, r) => acc + r.rating, 0);
    const averageRating =
      totalReviews > 0 ? Number((sumRatings / totalReviews).toFixed(1)) : 5.0;
    const recommendedCount = rows.filter((r) => r.rating >= 4).length;
    const recommendationRate =
      totalReviews > 0
        ? Math.round((recommendedCount / totalReviews) * 100)
        : 100;

    return {
      reviews: rows.map((r) => ({
        ...r,
        verifiedPurchase: r.verifiedPurchase === 1,
      })),
      summary: {
        averageRating,
        totalReviews,
        recommendationRate,
      },
    };
  }

  create(userId: number, authorName: string, dto: CreateReviewDto) {
    const db = this.dbService.getConnection();
    const orderRow = db
      .prepare(
        `SELECT id FROM orders WHERE userId = ? AND status != 'CANCELADO' LIMIT 1`,
      )
      .get(userId) as { id: number } | undefined;

    const verified = orderRow ? 1 : 0;
    const tag = (dto.tag || '').trim() || (verified ? 'Compra verificada' : 'Cliente Pingüi');

    const res = db
      .prepare(
        `INSERT INTO reviews (userId, authorName, tag, rating, comment, verifiedPurchase)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(userId, authorName, tag, dto.rating, dto.comment.trim(), verified);

    const created = db
      .prepare('SELECT * FROM reviews WHERE id = ?')
      .get(Number(res.lastInsertRowid)) as unknown as ReviewRow;

    return {
      ...created,
      verifiedPurchase: created.verifiedPurchase === 1,
    };
  }

  remove(id: number) {
    const db = this.dbService.getConnection();
    const existing = db
      .prepare('SELECT id FROM reviews WHERE id = ?')
      .get(id) as { id: number } | undefined;

    if (!existing) {
      throw new NotFoundException('Reseña no encontrada');
    }

    db.prepare('DELETE FROM reviews WHERE id = ?').run(id);
    return { deleted: true, id };
  }
}
