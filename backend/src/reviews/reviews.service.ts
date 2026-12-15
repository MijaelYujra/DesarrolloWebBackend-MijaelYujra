import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/postgres-database.service';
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

  async getAll() {
    const rows = await this.dbService.query<ReviewRow>(
      'SELECT * FROM reviews ORDER BY id DESC',
    );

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

  async create(userId: number, authorName: string, dto: CreateReviewDto) {
    const orderRow = await this.dbService.queryOne<{ id: number }>(
      `SELECT id FROM orders WHERE userId = ? AND status != 'CANCELADO' LIMIT 1`,
      [userId],
    );

    const verified = orderRow ? 1 : 0;
    const tag = (dto.tag || '').trim() || (verified ? 'Compra verificada' : 'Cliente Pingüi');

    const createdId = await this.dbService.queryOne<{ id: number }>(
      `INSERT INTO reviews (userId, authorName, tag, rating, comment, verifiedPurchase)
       VALUES (?, ?, ?, ?, ?, ?)
       RETURNING id`,
      [userId, authorName, tag, dto.rating, dto.comment.trim(), verified],
    );

    if (!createdId) {
      throw new Error('PostgreSQL did not return the created review ID');
    }

    const created = await this.dbService.queryOne<ReviewRow>(
      'SELECT * FROM reviews WHERE id = ?',
      [createdId.id],
    );
    if (!created) {
      throw new NotFoundException('Reseña creada no encontrada');
    }

    return {
      ...created,
      verifiedPurchase: created.verifiedPurchase === 1,
    };
  }

  async remove(id: number) {
    const existing = await this.dbService.queryOne<{ id: number }>(
      'SELECT id FROM reviews WHERE id = ?',
      [id],
    );

    if (!existing) {
      throw new NotFoundException('Reseña no encontrada');
    }

    await this.dbService.execute('DELETE FROM reviews WHERE id = ?', [id]);
    return { deleted: true, id };
  }
}
