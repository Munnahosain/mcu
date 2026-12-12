import { NextResponse } from 'next/server';
import { connectToDatabase } from '@/server/db/mongodb';
import { User } from '@/server/models/User';
import { Payment } from '@/server/models/Payment';
import { SupportTicket } from '@/server/models/SupportTicket';

export interface TicketListFilters {
  status?: 'open' | 'in_progress' | 'waiting_for_user' | 'waiting_for_support' | 'resolved' | 'closed';
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  search?: string;
}

export interface TicketListResult {
  tickets: Array<{ _id: string } & Record<string, unknown>>;
  pagination: { page: number; limit: number; total: number; pages: number };
  stats: { [key: string]: number };
  urgent: number;
  resolvedToday: number;
}

export async function getTicketList(filters: TicketListFilters, page = 1, limit = 20) {
  await connectToDatabase();

  const urlParams = new URL((' ' + (filters.search || '')).split(' ').slice(1).join(' '));
  const search = filters.search || '';

  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const [users, payments] = await Promise.all([
    User.find({ $or: [{ name: { $regex: escaped, $options: 'i' } }, { email: { $regex: escaped, $options: 'i' } }] }, { _id: 1 }).limit(100).lean(),
    Payment.find({ $or: [{ paymentId: { $regex: escaped, $options: 'i' } }, { transactionId: { $regex: escaped, $options: 'i' } }] }, { _id: 1 }).limit(100).lean(),
  ]);

  const query: Record<string, unknown> = {};
  if (filters.status && ['open', 'in_progress', 'waiting_for_user', 'waiting_for_support', 'resolved', 'closed'].includes(filters.status)) query.status = filters.status;
  if (filters.priority && ['low', 'normal', 'high', 'urgent'].includes(filters.priority)) query.priority = filters.priority;
  if (search) {
    query.$or = [{ ticketNumber: { $regex: escaped, $options: 'i' } }, { subject: { $regex: escaped, $options: 'i' } }, { userId: { $in: users.map((user) => user._id) } }, { relatedPaymentId: { $in: payments.map((payment) => payment._id) } }];
  }

  const [tickets, total, stats] = await Promise.all([
    SupportTicket.find(query).populate('userId', 'name email').populate('categoryId', 'name slug color').populate('assignedTo', 'name email role').sort({ lastMessageAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    SupportTicket.countDocuments(query),
    SupportTicket.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  const summary = stats.reduce((result, item) => { result[item._id as string] = item.count; return result; }, {} as Record<string, number>);
  const urgent = await SupportTicket.countDocuments({ priority: 'urgent', status: { $nin: ['closed', 'resolved'] } });
  const resolvedToday = await SupportTicket.countDocuments({ status: 'resolved', resolvedAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) } });

  return {
    tickets: tickets.map((ticket) => ({ ...ticket, _id: String(ticket._id) })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    stats: { ...summary, urgent, resolvedToday },
  };
}