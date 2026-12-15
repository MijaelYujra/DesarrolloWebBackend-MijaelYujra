import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AssistantModule } from './assistant/assistant.module';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { DatabaseModule } from './database/database.module';
import { OrdersModule } from './orders/orders.module';
import { ReviewsModule } from './reviews/reviews.module';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    CatalogModule,
    OrdersModule,
    ReviewsModule,
    AssistantModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
